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

import lombok.extern.log4j.Log4j2;
import org.springframework.http.HttpCookie;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseCookie;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

/**
 * CloudBeaver reads the user and teams of the reverse proxy headers (X-User, X-Role) only when a session logs in,
 * and keeps them for the whole session (12 hours, renewed by the portal while the data marts page is open). So a
 * role changed in the portal did not reach CloudBeaver, even after a page reload.
 * <p>
 * The gateway therefore keeps a fingerprint of the user and teams it sent in a cookie next to the CloudBeaver session
 * cookie. When CloudBeaver is (re)loaded with other teams than the fingerprint, the gateway drops the CloudBeaver
 * session cookie, so CloudBeaver starts a new session, which logs in with the current teams.
 * <p>
 * Only page loads are checked, not the API calls of a running CloudBeaver UI, which would lose its session in the
 * middle of the work.
 */
@Log4j2
public final class CbSessionRenewal {

    static final String CB_SESSION_COOKIE_NAME = "cb-session-id";
    static final String TEAMS_COOKIE_NAME = "hd-cb-teams";
    /**
     * The path CloudBeaver sets its session cookie on, and the path it is served on through the portal.
     */
    static final String CB_COOKIE_PATH = "/cloudbeaver/";
    private static final Duration TEAMS_COOKIE_MAX_AGE = Duration.ofHours(12);
    private static final String SEC_FETCH_DEST = "Sec-Fetch-Dest";
    private static final List<String> PAGE_DESTINATIONS = List.of("document", "iframe");

    private CbSessionRenewal() {
    }

    public static ServerWebExchange renewSessionIfTeamsChanged(ServerWebExchange exchange, String email, String cbRolesHeader) {
        ServerHttpRequest request = exchange.getRequest();
        if (email == null || !isCbPageLoad(request)) {
            return exchange;
        }
        String fingerprint = fingerprint(email, cbRolesHeader);
        HttpCookie teamsCookie = request.getCookies().getFirst(TEAMS_COOKIE_NAME);
        if (teamsCookie != null && fingerprint.equals(teamsCookie.getValue())) {
            return exchange;
        }
        ServerHttpResponse response = exchange.getResponse();
        boolean secure = isSecure(request);
        response.addCookie(teamsCookie(fingerprint, secure));
        if (request.getCookies().getFirst(CB_SESSION_COOKIE_NAME) == null) {
            return exchange;
        }

        log.info("CloudBeaver teams of {} changed, starting a new CloudBeaver session", email);
        response.beforeCommit(() -> {
            // the browser forgets the old session, unless CloudBeaver has already sent the new one
            if (!setsCookie(response.getHeaders(), CB_SESSION_COOKIE_NAME)) {
                response.addCookie(expiredCbSessionCookie(secure));
            }
            return Mono.empty();
        });
        String cookieHeader = request.getHeaders().getFirst(HttpHeaders.COOKIE);
        String remainingCookies = removeCookie(cookieHeader, CB_SESSION_COOKIE_NAME);
        return exchange.mutate()
                .request(r -> r.headers(h -> {
                    if (remainingCookies.isEmpty()) {
                        h.remove(HttpHeaders.COOKIE);
                    } else {
                        h.set(HttpHeaders.COOKIE, remainingCookies);
                    }
                }))
                .build();
    }

    /**
     * A GET of a CloudBeaver page, as a tab or as the iframe of the portal. Browsers that do not send Sec-Fetch-Dest
     * are recognized by the Accept header.
     */
    static boolean isCbPageLoad(ServerHttpRequest request) {
        if (request.getMethod() != HttpMethod.GET || !request.getPath().value().startsWith(CB_COOKIE_PATH)) {
            return false;
        }
        String destination = request.getHeaders().getFirst(SEC_FETCH_DEST);
        if (destination != null) {
            return PAGE_DESTINATIONS.contains(destination.toLowerCase(Locale.ROOT));
        }
        String accept = request.getHeaders().getFirst(HttpHeaders.ACCEPT);
        return accept != null && accept.contains("text/html");
    }

    /**
     * Hash of the user and the sorted teams, as the order of the teams in the header is not stable.
     */
    static String fingerprint(String email, String cbRolesHeader) {
        String teams = cbRolesHeader == null ? "" : Arrays.stream(cbRolesHeader.split("\\|"))
                .filter(team -> !team.isBlank())
                .sorted()
                .collect(Collectors.joining("|"));
        String value = email.toLowerCase(Locale.ROOT) + "\n" + teams;
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    static String removeCookie(String cookieHeader, String cookieName) {
        if (cookieHeader == null) {
            return "";
        }
        return Arrays.stream(cookieHeader.split(";"))
                .map(String::trim)
                .filter(cookie -> !cookie.isEmpty() && !cookie.startsWith(cookieName + "="))
                .collect(Collectors.joining("; "));
    }

    private static boolean setsCookie(HttpHeaders responseHeaders, String cookieName) {
        List<String> setCookies = responseHeaders.get(HttpHeaders.SET_COOKIE);
        return setCookies != null && setCookies.stream().anyMatch(setCookie -> setCookie.startsWith(cookieName + "="));
    }

    private static boolean isSecure(ServerHttpRequest request) {
        String forwardedProto = request.getHeaders().getFirst("X-Forwarded-Proto");
        return request.getSslInfo() != null || "https".equalsIgnoreCase(forwardedProto);
    }

    private static ResponseCookie teamsCookie(String fingerprint, boolean secure) {
        return ResponseCookie.from(TEAMS_COOKIE_NAME, fingerprint)
                .path(CB_COOKIE_PATH)
                .maxAge(TEAMS_COOKIE_MAX_AGE)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .build();
    }

    private static ResponseCookie expiredCbSessionCookie(boolean secure) {
        return ResponseCookie.from(CB_SESSION_COOKIE_NAME, "")
                .path(CB_COOKIE_PATH)
                .maxAge(Duration.ZERO)
                .httpOnly(true)
                .secure(secure)
                .build();
    }
}
