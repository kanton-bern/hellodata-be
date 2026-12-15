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
package ch.bedag.dap.hellodata.portal.homescreen.controller;

import ch.bedag.dap.hellodata.portal.base.HDControllerTest;
import ch.bedag.dap.hellodata.portal.homescreen.data.*;
import ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenChartPreviewService;
import ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(HomescreenController.class)
class HomescreenControllerTest extends HDControllerTest {

    @MockitoBean
    private HomescreenService homescreenService;
    @MockitoBean
    private HomescreenChartPreviewService chartPreviewService;

    @Test
    void getHomescreen_withoutToken_isRejected() throws Exception {
        mockMvc.perform(get("/homescreen")).andExpect(status().isUnauthorized());
        verifyNoInteractions(homescreenService);
    }

    @Test
    void getHomescreen_anyLoggedInUser_mayReadTheirOwnHomescreen() throws Exception {
        when(homescreenService.getHomescreen()).thenReturn(new HomescreenDto(new HomescreenLayout(1, List.of()), null, false, false, List.of(), List.of(),
                List.of(), HomescreenSettings.defaults()));

        mockMvc.perform(get("/homescreen").header("authorization", generateToken(Set.of()))).andExpect(status().isOk());
    }

    @Test
    void addFavourite_invalidRequest_isABadRequest_andNeverReachesTheService() throws Exception {
        mockMvc.perform(post("/homescreen/favourites").header("authorization", generateToken(Set.of("DASHBOARDS")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(asJsonString(new FavouriteRequest(FavouriteItemType.DASHBOARD, "dd01", "bd01", " "))))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(homescreenService);
    }

    @Test
    void saveLayout_withoutLayout_isABadRequest() throws Exception {
        mockMvc.perform(put("/homescreen/layout").header("authorization", generateToken(Set.of()))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(homescreenService);
    }

    @Test
    void saveLayout_staleVersion_isAConflict() throws Exception {
        when(homescreenService.saveLayout(any())).thenThrow(new ResponseStatusException(HttpStatus.CONFLICT, "stale"));

        mockMvc.perform(put("/homescreen/layout").header("authorization", generateToken(Set.of()))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1,\"layout\":{\"schemaVersion\":1,\"widgets\":[]}}"))
                .andExpect(status().isConflict());
    }

    @Test
    void saveLayout_concurrentWrite_isAConflict_notAServerError() throws Exception {
        when(homescreenService.saveLayout(any())).thenThrow(new ObjectOptimisticLockingFailureException(Object.class, UUID.randomUUID()));

        mockMvc.perform(put("/homescreen/layout").header("authorization", generateToken(Set.of()))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"layout\":{\"schemaVersion\":1,\"widgets\":[]}}"))
                .andExpect(status().isConflict());
    }

    @Test
    void reorderFavourites_tooManyIds_isABadRequest() throws Exception {
        List<UUID> ids = Stream.generate(UUID::randomUUID).limit(201).toList();

        mockMvc.perform(put("/homescreen/favourites/order").header("authorization", generateToken(Set.of()))
                        .contentType(MediaType.APPLICATION_JSON).content(asJsonString(ids)))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(homescreenService);
    }

    @Test
    void removeFavourite_returnsNoContent() throws Exception {
        UUID id = UUID.randomUUID();

        mockMvc.perform(delete("/homescreen/favourites/" + id).header("authorization", generateToken(Set.of()))).andExpect(status().isNoContent());
        verify(homescreenService).removeFavourite(id);
    }

    @Test
    void addFavourite_itemNotVisible_isForbidden() throws Exception {
        when(homescreenService.addFavourite(any())).thenThrow(new ResponseStatusException(HttpStatus.FORBIDDEN));

        mockMvc.perform(post("/homescreen/favourites").header("authorization", generateToken(Collections.emptySet()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(asJsonString(new FavouriteRequest(FavouriteItemType.DASHBOARD, "dd01", "bd01", "6"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void recordRecent_returnsNoContent_andPassesTheVisitOn() throws Exception {
        RecentVisitRequest request = new RecentVisitRequest(FavouriteItemType.LINEAGE, "dd01", "project-a", "Project A");

        mockMvc.perform(post("/homescreen/recent").header("authorization", generateToken(Set.of()))
                        .contentType(MediaType.APPLICATION_JSON).content(asJsonString(request)))
                .andExpect(status().isNoContent());
        verify(homescreenService).recordRecent(request);
    }

    @Test
    void recordRecent_invalidRequest_isABadRequest_andNeverReachesTheService() throws Exception {
        mockMvc.perform(post("/homescreen/recent").header("authorization", generateToken(Set.of()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(asJsonString(new RecentVisitRequest(FavouriteItemType.DATA_MART, "dd01", " ", "x"))))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(homescreenService);
    }

    @Test
    void pinChart_invalidIds_isABadRequest_andNeverReachesTheService() throws Exception {
        mockMvc.perform(post("/homescreen/charts").header("authorization", generateToken(Set.of("DASHBOARDS")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(asJsonString(new PinChartRequest("bd01", 0, 10))))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(homescreenService);
    }

    @Test
    void chartInfo_isNeverCachedByTheBrowser() throws Exception {
        when(homescreenService.chartInfo("chart-1")).thenReturn(new ChartInfoDto("Revenue", "https://superset.example.ch/", 5, 10));

        mockMvc.perform(get("/homescreen/charts/chart-1").header("authorization", generateToken(Set.of("DASHBOARDS"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.chartName").value("Revenue"))
                .andExpect(jsonPath("$.instanceUrl").value("https://superset.example.ch/"))
                .andExpect(jsonPath("$.chartId").value(10));
    }

    @Test
    void chartInfo_chartTheUserMayNoLongerOpen_isForbidden() throws Exception {
        when(homescreenService.chartInfo("chart-1")).thenThrow(new ResponseStatusException(HttpStatus.FORBIDDEN));

        mockMvc.perform(get("/homescreen/charts/chart-1").header("authorization", generateToken(Set.of("DASHBOARDS"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void chartInfo_invalidWidgetId_isABadRequest() throws Exception {
        mockMvc.perform(get("/homescreen/charts/a b").header("authorization", generateToken(Set.of("DASHBOARDS"))))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(homescreenService);
    }

    @Test
    void chartPreview_isNeverCachedByTheBrowser() throws Exception {
        when(chartPreviewService.preview("chart-1", null)).thenReturn(new ChartPreviewDto("Revenue", "AQID", java.time.Instant.parse("2026-12-03T10:00:00Z")));

        mockMvc.perform(get("/homescreen/charts/chart-1/preview").header("authorization", generateToken(Set.of("DASHBOARDS"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.chartName").value("Revenue"));
    }

    @Test
    void chartPreview_oldRefreshParameter_isIgnored() throws Exception {
        when(chartPreviewService.preview("chart-1", null)).thenReturn(new ChartPreviewDto("Revenue", "AQID", java.time.Instant.parse("2026-12-03T10:00:00Z")));

        mockMvc.perform(get("/homescreen/charts/chart-1/preview?refresh=true").header("authorization", generateToken(Set.of("DASHBOARDS"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.chartName").value("Revenue"));
    }

    @Test
    void chartPreview_invalidWidgetId_isABadRequest() throws Exception {
        mockMvc.perform(get("/homescreen/charts/a b/preview").header("authorization", generateToken(Set.of("DASHBOARDS"))))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(chartPreviewService);
    }

    @Test
    void chartPreview_supersetWithoutScreenshots_isServiceUnavailable() throws Exception {
        when(chartPreviewService.preview("chart-1", null)).thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "off"));

        mockMvc.perform(get("/homescreen/charts/chart-1/preview").header("authorization", generateToken(Set.of("DASHBOARDS"))))
                .andExpect(status().isServiceUnavailable());
    }
}
