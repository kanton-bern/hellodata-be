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
package ch.bedag.dap.hellodata.portal.homescreen.service;

import ch.bedag.dap.hellodata.commons.security.HellodataAuthenticationToken;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.ChartScreenshotRequest.ChartSpec;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.DashboardPaletteResponse.ChartRef;
import ch.bedag.dap.hellodata.portal.homescreen.data.ChartPreviewDto;
import ch.bedag.dap.hellodata.portal.homescreen.data.WidgetSize;
import ch.bedag.dap.hellodata.portal.superset.pdfexport.ChartAccessGuard;
import ch.bedag.dap.hellodata.portal.superset.pdfexport.ScreenshotClient;
import ch.bedag.dap.hellodata.portal.superset.pdfexport.ScreenshotsUnavailableException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.security.concurrent.DelegatingSecurityContextExecutorService;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeoutException;

import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.INSTANCE;
import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.chart;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class HomescreenChartPreviewServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-03T10:00:00Z");
    private static final byte[] PNG = {1, 2, 3};

    @Mock
    private HomescreenService homescreenService;
    @Mock
    private ChartAccessGuard chartAccessGuard;
    @Mock
    private ScreenshotClient screenshotClient;

    private final ChartScreenshotAvailability availability = new ChartScreenshotAvailability(Optional.of(Clock.fixed(NOW, ZoneOffset.UTC)));
    private ExecutorService executor;
    private HomescreenChartPreviewService service;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(new HellodataAuthenticationToken(UUID.randomUUID(), "Jane", "Doe", "jane@example.com", false, Set.of("DASHBOARDS")));
        executor = new DelegatingSecurityContextExecutorService(Executors.newSingleThreadExecutor());
        service = previewService(executor);
        given(homescreenService.findPinnedChart("c1")).willReturn(chart("c1", 5, 10, 0, 0));
        given(chartAccessGuard.assertMayRenderChart(INSTANCE, 5, 10)).willReturn(new ChartRef(10, "Revenue"));
        given(screenshotClient.fetchScreenshots(eq(INSTANCE), anyString(), anyList(), any(), anyBoolean())).willReturn(Map.of("home-10-6x4", PNG));
    }

    @AfterEach
    void tearDown() {
        executor.shutdownNow();
        SecurityContextHolder.clearContext();
    }

    @Test
    void preview_forcesAFreshRender_onlyWhenRefreshIsAskedFor_andTheChartHasAnInterval() {
        given(homescreenService.findPinnedChart("c1")).willReturn(chart("c1", 5, 10, 0, 0, 60));
        given(homescreenService.findPinnedChart("c2")).willReturn(chart("c2", 5, 10, 0, 0));

        service.preview("c1", true);
        verify(screenshotClient).fetchScreenshots(eq(INSTANCE), anyString(), anyList(), any(), eq(true));

        service.preview("c1", false);
        service.preview("c2", true);
        verify(screenshotClient, times(2)).fetchScreenshots(eq(INSTANCE), anyString(), anyList(), any(), eq(false));
    }

    @Test
    void preview_rendersAsTheCurrentUser_inTheShapeOfTheTile_withAShortTimeout() {
        ChartPreviewDto preview = service.preview("c1", false);

        assertThat(preview.chartName()).isEqualTo("Revenue");
        assertThat(Base64.getDecoder().decode(preview.image())).isEqualTo(PNG);
        assertThat(preview.renderedAt()).isEqualTo(NOW);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ChartSpec>> specs = ArgumentCaptor.forClass(List.class);
        verify(screenshotClient).fetchScreenshots(eq(INSTANCE), eq("jane@example.com"), specs.capture(), eq(HomescreenChartPreviewService.RENDER_TIMEOUT), eq(false));
        assertThat(specs.getValue()).singleElement().satisfies(spec -> {
            assertThat(spec.getChartId()).isEqualTo(10);
            assertThat(spec.getWidth()).isEqualTo(600);
            assertThat(spec.getHeight()).isEqualTo(320);
        });
    }

    @Test
    void preview_withASize_rendersForThatSize_insteadOfTheStoredOne() {
        given(screenshotClient.fetchScreenshots(eq(INSTANCE), anyString(), anyList(), any(), anyBoolean())).willReturn(Map.of("home-10-12x4", PNG));

        ChartPreviewDto preview = service.preview("c1", false, WidgetSize.WIDE);

        assertThat(Base64.getDecoder().decode(preview.image())).isEqualTo(PNG);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ChartSpec>> specs = ArgumentCaptor.forClass(List.class);
        verify(screenshotClient).fetchScreenshots(eq(INSTANCE), anyString(), specs.capture(), any(), eq(false));
        assertThat(specs.getValue()).singleElement().satisfies(spec -> {
            assertThat(spec.getWidth()).isEqualTo(1200);
            assertThat(spec.getHeight()).isEqualTo(320);
        });
    }

    @Test
    void preview_chartNoLongerOnTheDashboard_isForbidden_andNothingIsRendered() {
        willThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).given(chartAccessGuard).assertMayRenderChart(INSTANCE, 5, 10);

        assertThatThrownBy(() -> service.preview("c1", false))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        verifyNoInteractions(screenshotClient);
    }

    @Test
    void preview_instanceWithoutScreenshots_isUnavailable_andIsNotAskedAgainForAWhile() {
        given(screenshotClient.fetchScreenshots(eq(INSTANCE), anyString(), anyList(), any(), anyBoolean())).willThrow(new ScreenshotsUnavailableException("off"));

        for (int i = 0; i < 2; i++) {
            assertThatThrownBy(() -> service.preview("c1", false))
                    .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
        }
        verify(screenshotClient, times(1)).fetchScreenshots(anyString(), anyString(), anyList(), any(), anyBoolean());
        assertThat(availability.isUnavailable(INSTANCE.toUpperCase())).isTrue();
    }

    @Test
    void preview_emptyImage_isABadGateway() {
        given(screenshotClient.fetchScreenshots(eq(INSTANCE), anyString(), anyList(), any(), anyBoolean())).willReturn(Map.of());

        assertThatThrownBy(() -> service.preview("c1", false))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY));
    }

    @Test
    void preview_unexpectedFailure_isABadGateway_withoutLeakingDetails() {
        given(screenshotClient.fetchScreenshots(eq(INSTANCE), anyString(), anyList(), any(), anyBoolean())).willThrow(new IllegalStateException("secret internals"));

        assertThatThrownBy(() -> service.preview("c1", false))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> {
                    assertThat(e.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
                    assertThat(e.getReason()).doesNotContain("secret");
                });
    }

    @Test
    void preview_fullQueue_isRefusedAtOnce() {
        ExecutorService full = mock(ExecutorService.class);
        given(full.submit(any(java.util.concurrent.Callable.class))).willThrow(new RejectedExecutionException());

        assertThatThrownBy(() -> previewService(full).preview("c1", false))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
    }

    @Test
    @SuppressWarnings("unchecked")
    void preview_renderTakingTooLong_isAGatewayTimeout_andTheRenderIsCancelled() throws Exception {
        Future<ChartPreviewDto> slow = mock(Future.class);
        given(slow.get(anyLong(), any())).willThrow(new TimeoutException());
        ExecutorService pool = mock(ExecutorService.class);
        given(pool.submit(any(java.util.concurrent.Callable.class))).willReturn(slow);

        assertThatThrownBy(() -> previewService(pool).preview("c1", false))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.GATEWAY_TIMEOUT));
        verify(slow).cancel(true);
    }

    @Test
    void preview_unknownWidget_isNotFound_beforeAnythingIsRendered() {
        given(homescreenService.findPinnedChart("nope")).willThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> service.preview("nope", false)).isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(chartAccessGuard, screenshotClient);
    }

    private HomescreenChartPreviewService previewService(ExecutorService pool) {
        return new HomescreenChartPreviewService(homescreenService, chartAccessGuard, screenshotClient, availability, pool, Optional.of(Clock.fixed(NOW, ZoneOffset.UTC)));
    }
}
