/*
 * Copyright © 2024, Kanton Bern
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *     * Redistributions of source code must retain the above copyright
 *       notice, this list of conditions and the following disclaimer.
 *     * Redistributions in binary form must reproduce the above copyright
 *       notice, this list of conditions and the following disclaimer in the
 *       documentation and/or other materials provided with the distribution.
 *     * Neither the name of the <organization> nor the
 *       names of its contributors may be used to endorse or promote products
 *       derived from this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL <COPYRIGHT HOLDER> BE LIABLE FOR ANY
 * DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
 * ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */
package ch.bedag.dap.hellodata.cloudbeaver.gateway.filters;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpCookie;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ServerWebExchange;

import static ch.bedag.dap.hellodata.cloudbeaver.gateway.filters.CbSessionRenewal.CB_SESSION_COOKIE_NAME;
import static ch.bedag.dap.hellodata.cloudbeaver.gateway.filters.CbSessionRenewal.TEAMS_COOKIE_NAME;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CbSessionRenewalTest {

    private static final String EMAIL = "user@example.com";
    private static final String DEMO = "DEMO_READ_DM";
    private static final String SHOWCASE = "SHOWCASE_READ_DM";

    @Test
    void pageLoadWithChangedTeamsDropsTheCloudBeaverSession() {
        String oldTeamsCookie = TEAMS_COOKIE_NAME + "=" + CbSessionRenewal.fingerprint(EMAIL, SHOWCASE);
        MockServerWebExchange exchange = pageLoad("cb-session-id=old; " + oldTeamsCookie + "; other=1");

        ServerWebExchange result = CbSessionRenewal.renewSessionIfTeamsChanged(exchange, EMAIL, DEMO);

        assertEquals(oldTeamsCookie + "; other=1", result.getRequest().getHeaders().getFirst(HttpHeaders.COOKIE));
        assertEquals(CbSessionRenewal.fingerprint(EMAIL, DEMO), exchange.getResponse().getCookies().getFirst(TEAMS_COOKIE_NAME).getValue());

        exchange.getResponse().setComplete().block();
        ResponseCookie expired = exchange.getResponse().getCookies().getFirst(CB_SESSION_COOKIE_NAME);
        assertEquals("", expired.getValue());
        assertTrue(expired.getMaxAge().isZero());
        assertEquals("/cloudbeaver/", expired.getPath());
    }

    @Test
    void newCloudBeaverSessionCookieIsNotOverwritten() {
        MockServerWebExchange exchange = pageLoad("cb-session-id=old");

        CbSessionRenewal.renewSessionIfTeamsChanged(exchange, EMAIL, DEMO);
        exchange.getResponse().getHeaders().add(HttpHeaders.SET_COOKIE, "cb-session-id=new; Path=/cloudbeaver/");
        exchange.getResponse().setComplete().block();

        assertNull(exchange.getResponse().getCookies().getFirst(CB_SESSION_COOKIE_NAME));
    }

    @Test
    void pageLoadWithTheSameTeamsKeepsTheSession() {
        MockServerWebExchange exchange = pageLoad("cb-session-id=old; " + TEAMS_COOKIE_NAME + "=" + CbSessionRenewal.fingerprint(EMAIL, SHOWCASE + "|" + DEMO));

        ServerWebExchange result = CbSessionRenewal.renewSessionIfTeamsChanged(exchange, EMAIL, DEMO + "|" + SHOWCASE);

        assertSame(exchange, result);
        assertTrue(exchange.getResponse().getCookies().isEmpty());
    }

    @Test
    void firstPageLoadWithoutSessionOnlyRemembersTheTeams() {
        MockServerWebExchange exchange = pageLoad(null);

        ServerWebExchange result = CbSessionRenewal.renewSessionIfTeamsChanged(exchange, EMAIL, DEMO);

        assertSame(exchange, result);
        assertEquals(CbSessionRenewal.fingerprint(EMAIL, DEMO), exchange.getResponse().getCookies().getFirst(TEAMS_COOKIE_NAME).getValue());
        assertNull(exchange.getResponse().getCookies().getFirst(CB_SESSION_COOKIE_NAME));
    }

    @Test
    void apiCallsOfTheRunningUiKeepTheSession() {
        MockServerWebExchange exchange = MockServerWebExchange.from(withCookies(MockServerHttpRequest.post("/cloudbeaver/api/gql")
                .header("Sec-Fetch-Dest", "empty"), "cb-session-id=old"));

        ServerWebExchange result = CbSessionRenewal.renewSessionIfTeamsChanged(exchange, EMAIL, DEMO);

        assertSame(exchange, result);
        assertTrue(exchange.getResponse().getCookies().isEmpty());
    }

    @Test
    void pageLoadIsRecognized() {
        assertTrue(CbSessionRenewal.isCbPageLoad(MockServerHttpRequest.get("/cloudbeaver/").header("Sec-Fetch-Dest", "iframe").build()));
        assertTrue(CbSessionRenewal.isCbPageLoad(MockServerHttpRequest.get("/cloudbeaver/").header("Sec-Fetch-Dest", "document").build()));
        assertTrue(CbSessionRenewal.isCbPageLoad(MockServerHttpRequest.get("/cloudbeaver/").header(HttpHeaders.ACCEPT, "text/html,*/*").build()));
        assertFalse(CbSessionRenewal.isCbPageLoad(MockServerHttpRequest.get("/cloudbeaver/api/ws").header("Sec-Fetch-Dest", "websocket").build()));
        assertFalse(CbSessionRenewal.isCbPageLoad(MockServerHttpRequest.get("/cloudbeaver/static/app.js").header("Sec-Fetch-Dest", "script").build()));
        assertFalse(CbSessionRenewal.isCbPageLoad(MockServerHttpRequest.get("/actuator/health").header("Sec-Fetch-Dest", "document").build()));
    }

    @Test
    void fingerprintDependsOnUserAndTeamsButNotOnTheirOrder() {
        assertEquals(CbSessionRenewal.fingerprint(EMAIL, DEMO + "|" + SHOWCASE), CbSessionRenewal.fingerprint("User@Example.com", SHOWCASE + "|" + DEMO));
        assertNotEquals(CbSessionRenewal.fingerprint(EMAIL, DEMO), CbSessionRenewal.fingerprint(EMAIL, SHOWCASE));
        assertNotEquals(CbSessionRenewal.fingerprint(EMAIL, DEMO), CbSessionRenewal.fingerprint("other@example.com", DEMO));
        assertEquals(CbSessionRenewal.fingerprint(EMAIL, ""), CbSessionRenewal.fingerprint(EMAIL, null));
    }

    private static MockServerWebExchange pageLoad(String cookies) {
        MockServerHttpRequest.BaseBuilder<?> request = MockServerHttpRequest.get("/cloudbeaver/").header("Sec-Fetch-Dest", "iframe");
        return MockServerWebExchange.from(withCookies(request, cookies));
    }

    /**
     * Unlike the server, the mock request does not parse the Cookie header, so the cookies are set both ways.
     */
    private static MockServerHttpRequest.BaseBuilder<?> withCookies(MockServerHttpRequest.BaseBuilder<?> request, String cookies) {
        if (cookies != null) {
            request.header(HttpHeaders.COOKIE, cookies);
            for (String cookie : cookies.split("; ")) {
                String[] nameAndValue = cookie.split("=", 2);
                request.cookie(new HttpCookie(nameAndValue[0], nameAndValue[1]));
            }
        }
        return request;
    }
}
