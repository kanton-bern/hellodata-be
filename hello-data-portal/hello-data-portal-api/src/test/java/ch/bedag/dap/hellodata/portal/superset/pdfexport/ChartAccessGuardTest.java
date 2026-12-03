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
package ch.bedag.dap.hellodata.portal.superset.pdfexport;

import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.DashboardPaletteResponse;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.DashboardPaletteResponse.ChartRef;
import ch.bedag.dap.hellodata.portal.superset.service.DashboardService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ChartAccessGuardTest {

    private static final String INSTANCE = "bd01";
    private static final long DASHBOARD_ID = 7;

    @Mock
    private DashboardService dashboardService;
    @Mock
    private PaletteClient paletteClient;
    @InjectMocks
    private ChartAccessGuard guard;

    static Stream<Arguments> chartRequests() {
        return Stream.of(
                Arguments.of("single chart on dashboard", List.of(10L, 11L), List.of(10L), true),
                Arguments.of("all charts on dashboard", List.of(10L, 11L), List.of(10L, 11L), true),
                Arguments.of("chart from another dashboard", List.of(10L, 11L), List.of(99L), false),
                Arguments.of("one foreign chart among valid ones", List.of(10L, 11L), List.of(10L, 99L), false),
                Arguments.of("dashboard without charts", List.of(), List.of(10L), false));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("chartRequests")
    void assertMayRenderCharts_allowsOnlyChartsPlacedOnTheDashboard(String name, List<Long> chartsOnDashboard, List<Long> requested, boolean allowed) {
        given(paletteClient.fetchPalette(INSTANCE, DASHBOARD_ID))
                .willReturn(new DashboardPaletteResponse(chartsOnDashboard.stream().map(id -> new ChartRef(id, "chart " + id)).toList(), "{}"));

        if (allowed) {
            assertThatCode(() -> guard.assertMayRenderCharts(INSTANCE, DASHBOARD_ID, requested)).doesNotThrowAnyException();
        } else {
            assertThatThrownBy(() -> guard.assertMayRenderCharts(INSTANCE, DASHBOARD_ID, requested))
                    .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        }
        verify(dashboardService).assertCurrentUserMayAccess(INSTANCE, DASHBOARD_ID);
    }

    @Test
    void assertMayRenderCharts_paletteWithNullCharts_isForbidden() {
        given(paletteClient.fetchPalette(INSTANCE, DASHBOARD_ID)).willReturn(new DashboardPaletteResponse(null, null));

        assertThatThrownBy(() -> guard.assertMayRenderCharts(INSTANCE, DASHBOARD_ID, List.of(10L)))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void assertMayRenderCharts_noDashboardAccess_failsBeforeAskingTheSidecar() {
        willThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).given(dashboardService).assertCurrentUserMayAccess(INSTANCE, DASHBOARD_ID);

        assertThatThrownBy(() -> guard.assertMayRenderCharts(INSTANCE, DASHBOARD_ID, List.of(10L))).isInstanceOf(ResponseStatusException.class);
        verify(paletteClient, never()).fetchPalette(anyString(), anyLong());
    }

    @Test
    void assertMayRenderCharts_noCharts_checksOnlyTheDashboard() {
        guard.assertMayRenderCharts(INSTANCE, DASHBOARD_ID, List.of());

        verify(dashboardService).assertCurrentUserMayAccess(INSTANCE, DASHBOARD_ID);
        verify(paletteClient, never()).fetchPalette(anyString(), anyLong());
    }

    @Test
    void assertMayRenderChart_returnsTheChartAsSupersetNamesIt() {
        given(paletteClient.fetchPalette(INSTANCE, DASHBOARD_ID)).willReturn(new DashboardPaletteResponse(List.of(new ChartRef(10, "Revenue")), "{}"));

        assertThat(guard.assertMayRenderChart(INSTANCE, DASHBOARD_ID, 10).getName()).isEqualTo("Revenue");
        assertThatThrownBy(() -> guard.assertMayRenderChart(INSTANCE, DASHBOARD_ID, 99)).isInstanceOf(ResponseStatusException.class);
    }
}
