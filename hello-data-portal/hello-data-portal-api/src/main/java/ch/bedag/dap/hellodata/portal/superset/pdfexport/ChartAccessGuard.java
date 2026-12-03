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

import ch.bedag.dap.hellodata.commons.security.SecurityUtils;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.DashboardPaletteResponse;
import ch.bedag.dap.hellodata.portal.superset.service.DashboardService;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.apache.commons.collections4.CollectionUtils;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Gate for rendering Superset charts on behalf of the current user: the user must have access to the
 * dashboard, and every requested chart must be placed on that dashboard. Without the second check a
 * user with access to dashboard A could request a screenshot of any chart id by sending dashboard A.
 */
@Log4j2
@Service
@RequiredArgsConstructor
public class ChartAccessGuard {

    private final DashboardService dashboardService;
    private final PaletteClient paletteClient;

    public void assertMayRenderCharts(String instanceName, long dashboardId, Collection<Long> chartIds) {
        dashboardService.assertCurrentUserMayAccess(instanceName, dashboardId);
        if (CollectionUtils.isEmpty(chartIds)) {
            return;
        }
        chartsOf(instanceName, dashboardId, chartIds);
    }

    /** Single-chart variant that also returns the chart as Superset names it. */
    public DashboardPaletteResponse.ChartRef assertMayRenderChart(String instanceName, long dashboardId, long chartId) {
        dashboardService.assertCurrentUserMayAccess(instanceName, dashboardId);
        return chartsOf(instanceName, dashboardId, List.of(chartId)).get(chartId);
    }

    /** The requested charts by id; 403 if any of them is not placed on the dashboard. */
    private Map<Long, DashboardPaletteResponse.ChartRef> chartsOf(String instanceName, long dashboardId, Collection<Long> chartIds) {
        DashboardPaletteResponse palette = paletteClient.fetchPalette(instanceName, dashboardId);
        Map<Long, DashboardPaletteResponse.ChartRef> chartsOnDashboard = CollectionUtils.emptyIfNull(palette.getCharts()).stream()
                .collect(Collectors.toMap(DashboardPaletteResponse.ChartRef::getId, Function.identity(), (a, b) -> a));
        Set<Long> foreignCharts = chartIds.stream()
                .filter(chartId -> !chartsOnDashboard.containsKey(chartId))
                .collect(Collectors.toSet());
        if (!foreignCharts.isEmpty()) {
            log.warn("User {} requested charts {} that are not on dashboard {}/{}", SecurityUtils.getCurrentUserEmail(), foreignCharts, instanceName, dashboardId);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Requested chart is not part of the dashboard");
        }
        return chartsOnDashboard;
    }
}
