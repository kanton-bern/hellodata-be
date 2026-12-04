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

import ch.bedag.dap.hellodata.commons.security.SecurityUtils;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.ChartScreenshotRequest.ChartSpec;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.DashboardPaletteResponse;
import ch.bedag.dap.hellodata.portal.homescreen.data.ChartPreviewDto;
import ch.bedag.dap.hellodata.portal.homescreen.data.HomescreenWidget;
import ch.bedag.dap.hellodata.portal.homescreen.data.PinnedChart;
import ch.bedag.dap.hellodata.portal.homescreen.data.WidgetSize;
import ch.bedag.dap.hellodata.portal.superset.pdfexport.ChartAccessGuard;
import ch.bedag.dap.hellodata.portal.superset.pdfexport.ScreenshotClient;
import ch.bedag.dap.hellodata.portal.superset.pdfexport.ScreenshotsUnavailableException;
import lombok.extern.log4j.Log4j2;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Renders the image of one pinned chart (US-02, D16). Every render checks again that the user may
 * open the dashboard and that the chart is on it (D11), runs as the user so row level security
 * applies, and gives up after {@link #RENDER_TIMEOUT} so a slow Superset cannot hold the portal.
 */
@Log4j2
@Service
public class HomescreenChartPreviewService {

    public static final String EXECUTOR = "homescreenChartExecutor";
    static final Duration RENDER_TIMEOUT = Duration.ofSeconds(15);
    /** Screenshot size per grid cell, so the image keeps the shape of the tile. */
    static final int PX_PER_COLUMN = 100;
    static final int PX_PER_ROW = 80;
    static final String UNAVAILABLE = "Chart previews are not available on this Superset instance.";

    private final HomescreenService homescreenService;
    private final ChartAccessGuard chartAccessGuard;
    private final ScreenshotClient screenshotClient;
    private final ChartScreenshotAvailability availability;
    private final ExecutorService executor;
    private final Clock clock;

    public HomescreenChartPreviewService(HomescreenService homescreenService, ChartAccessGuard chartAccessGuard, ScreenshotClient screenshotClient,
                                         ChartScreenshotAvailability availability, @Qualifier(EXECUTOR) ExecutorService executor, Optional<Clock> clock) {
        this.homescreenService = homescreenService;
        this.chartAccessGuard = chartAccessGuard;
        this.screenshotClient = screenshotClient;
        this.availability = availability;
        this.executor = executor;
        this.clock = clock.orElse(Clock.systemUTC());
    }

    /**
     * @param refresh ask Superset for a fresh render instead of a cached one; only honoured for charts that have a refresh interval,
     *                so a client cannot force re-renders of any chart
     */
    public ChartPreviewDto preview(String widgetId, boolean refresh) {
        return preview(widgetId, refresh, null);
    }

    /**
     * @param size render for this size instead of the stored one (a resize in the edit mode, not saved yet); null: the
     *             stored size.
     */
    public ChartPreviewDto preview(String widgetId, boolean refresh, WidgetSize size) {
        HomescreenWidget stored = homescreenService.findPinnedChart(widgetId);
        HomescreenWidget widget = size == null ? stored
                : new HomescreenWidget(stored.id(), stored.type(), stored.x(), stored.y(), size.cols(), size.rows(), stored.hidden(), stored.chart());
        String instanceName = widget.chart().instanceName();
        if (availability.isUnavailable(instanceName)) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE);
        }
        Future<ChartPreviewDto> render;
        try {
            render = executor.submit(() -> render(widget, refresh));
        } catch (RejectedExecutionException e) {
            log.warn("Pinned chart render queue is full, refusing widget {}", widgetId);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Too many charts are being rendered. Try again in a moment.");
        }
        try {
            // a little longer than the render timeout, which also covers time spent in the queue
            return render.get(RENDER_TIMEOUT.plusSeconds(5).toMillis(), TimeUnit.MILLISECONDS);
        } catch (TimeoutException e) {
            render.cancel(true);
            throw new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT, "The chart is still being rendered. Try again in a moment.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            render.cancel(true);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Chart rendering was interrupted.");
        } catch (ExecutionException e) {
            throw unwrap(e.getCause(), instanceName);
        }
    }

    private ChartPreviewDto render(HomescreenWidget widget, boolean refresh) {
        PinnedChart chart = widget.chart();
        DashboardPaletteResponse.ChartRef ref = chartAccessGuard.assertMayRenderChart(chart.instanceName(), chart.dashboardId(), chart.chartId());
        String specId = "home-" + chart.chartId() + "-" + widget.w() + "x" + widget.h();
        ChartSpec spec = new ChartSpec(specId, chart.chartId(), widget.w() * PX_PER_COLUMN, widget.h() * PX_PER_ROW);
        Map<String, byte[]> pngs = screenshotClient.fetchScreenshots(chart.instanceName(), SecurityUtils.getCurrentUserEmail(), List.of(spec), RENDER_TIMEOUT, refresh && chart.refreshMinutes() != null);
        byte[] png = pngs.get(specId);
        if (png == null || png.length == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Superset returned no image for the chart.");
        }
        return new ChartPreviewDto(ref == null ? null : ref.getName(), Base64.getEncoder().encodeToString(png), Instant.now(clock));
    }

    private RuntimeException unwrap(Throwable cause, String instanceName) {
        if (cause instanceof ScreenshotsUnavailableException) {
            availability.markUnavailable(instanceName);
            return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE);
        }
        if (cause instanceof ResponseStatusException responseStatus) {
            return responseStatus;
        }
        log.error("Rendering a pinned chart failed", cause);
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The chart could not be rendered.");
    }
}
