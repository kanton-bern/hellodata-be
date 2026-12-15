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

import ch.bedag.dap.hellodata.commons.metainfomodel.service.MetaInfoResourceService;
import ch.bedag.dap.hellodata.commons.sidecars.modules.ModuleType;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.DashboardPaletteResponse;
import ch.bedag.dap.hellodata.commons.security.HellodataAuthenticationToken;
import ch.bedag.dap.hellodata.portal.homescreen.data.*;
import ch.bedag.dap.hellodata.portal.homescreen.entity.HomescreenFavouriteEntity;
import ch.bedag.dap.hellodata.portal.homescreen.entity.HomescreenLayoutEntity;
import ch.bedag.dap.hellodata.portal.homescreen.entity.HomescreenRecentItemEntity;
import ch.bedag.dap.hellodata.portal.homescreen.repository.HomescreenFavouriteRepository;
import ch.bedag.dap.hellodata.portal.homescreen.repository.HomescreenLayoutRepository;
import ch.bedag.dap.hellodata.portal.homescreen.repository.HomescreenRecentItemRepository;
import ch.bedag.dap.hellodata.portal.homescreen.repository.HomescreenRecentRepository;
import ch.bedag.dap.hellodata.portal.superset.pdfexport.ChartAccessGuard;
import ch.bedag.dap.hellodata.portalcommon.dashboard_access.entity.DashboardAccessEntity;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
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
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;

import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class HomescreenServiceTest {

    private static final UUID USER_ID = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");

    @Mock
    private HomescreenLayoutRepository layoutRepository;
    @Mock
    private HomescreenFavouriteRepository favouriteRepository;
    @Mock
    private HomescreenRecentRepository recentRepository;
    @Mock
    private HomescreenRecentItemRepository recentItemRepository;
    @Mock
    private HomescreenAccessFactory accessFactory;
    @Mock
    private ChartAccessGuard chartAccessGuard;
    @Mock
    private MetaInfoResourceService metaInfoResourceService;

    private final ObjectMapper objectMapper = JsonMapper.builder().findAndAddModules().build();
    private HomescreenService service;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(new HellodataAuthenticationToken(USER_ID, "Jane", "Doe", "jane@example.com", false, Set.of("DASHBOARDS")));
        given(accessFactory.forCurrentUser()).willReturn(access("DASHBOARDS"));
        given(layoutRepository.saveAndFlush(any())).willAnswer(invocation -> invocation.getArgument(0));
        given(favouriteRepository.saveAndFlush(any())).willAnswer(invocation -> {
            HomescreenFavouriteEntity entity = invocation.getArgument(0);
            entity.setId(UUID.randomUUID());
            return entity;
        });
        service = new HomescreenService(layoutRepository, favouriteRepository, recentRepository, recentItemRepository, accessFactory, chartAccessGuard, metaInfoResourceService,
                HomescreenLayoutValidator.DEFAULT_MAX_VISIBLE_CHARTS, objectMapper,
                Optional.of(Clock.fixed(NOW, ZoneOffset.UTC)));
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void getHomescreen_withoutSavedLayout_returnsTheDefaultLayout_notCustomised() {
        HomescreenDto dto = service.getHomescreen();

        assertThat(dto.customised()).isFalse();
        assertThat(dto.version()).isNull();
        assertThat(dto.maxVisibleCharts()).isEqualTo(HomescreenLayoutValidator.DEFAULT_MAX_VISIBLE_CHARTS);
        assertThat(types(dto.layout())).startsWith(WidgetType.DASHBOARDS, WidgetType.EXTERNAL_DASHBOARDS);
        assertThat(dto.catalogue()).extracting(WidgetCatalogueEntryDto::type).contains(WidgetType.RECENT).doesNotContain(WidgetType.DATA_MARTS);
    }

    @Test
    void getHomescreen_corruptOrFutureLayout_fallsBackToTheDefault_insteadOfFailing() {
        for (String broken : List.of("{not json", "{\"schemaVersion\":99,\"widgets\":[]}", "null")) {
            given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(broken, 3)));

            HomescreenDto dto = service.getHomescreen();

            assertThat(dto.customised()).as(broken).isFalse();
            assertThat(types(dto.layout())).as(broken).contains(WidgetType.DASHBOARDS);
        }
    }

    @Test
    void getHomescreen_widgetTypeRemovedFromTheCatalogue_isSkipped() {
        String stored = "{\"schemaVersion\":1,\"widgets\":[" +
                "{\"id\":\"dashboards\",\"type\":\"DASHBOARDS\",\"x\":0,\"y\":0,\"w\":6,\"h\":4,\"hidden\":false}," +
                "{\"id\":\"gone\",\"type\":\"REMOVED_WIDGET\",\"x\":6,\"y\":0,\"w\":6,\"h\":4,\"hidden\":false}]}";
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(stored, 2)));

        HomescreenDto dto = service.getHomescreen();

        assertThat(dto.customised()).isTrue();
        assertThat(dto.version()).isEqualTo(2);
        assertThat(types(dto.layout())).containsExactly(WidgetType.DASHBOARDS);
    }

    @Test
    void saveLayout_staleVersion_isAConflict_andNothingIsWritten() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 4)));

        assertThatThrownBy(() -> service.saveLayout(new SaveLayoutRequest(3L, layout(widget(WidgetType.DASHBOARDS, 0, 0)))))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void saveLayout_firstSaveWhileAnotherWindowAlreadySaved_isAConflict() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 0)));

        assertThatThrownBy(() -> service.saveLayout(new SaveLayoutRequest(null, layout(widget(WidgetType.DASHBOARDS, 0, 0)))))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void saveLayout_keepsThePreviousLayoutForUndo_andDropsWidgetsTheUserMayNotUse() {
        String before = json(layout(widget(WidgetType.DASHBOARDS, 0, 0)));
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(before, 4)));

        HomescreenDto dto = service.saveLayout(new SaveLayoutRequest(4L, layout(widget(WidgetType.DASHBOARDS, 0, 0), widget(WidgetType.DATA_MARTS, 6, 0),
                widget(WidgetType.FAQ, 0, 4))));

        ArgumentCaptor<HomescreenLayoutEntity> saved = ArgumentCaptor.forClass(HomescreenLayoutEntity.class);
        verify(layoutRepository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getPreviousLayout()).isEqualTo(before);
        assertThat(saved.getValue().getLayout()).doesNotContain("DATA_MARTS");
        assertThat(types(dto.layout())).containsExactly(WidgetType.DASHBOARDS, WidgetType.FAQ);
        assertThat(dto.undoAvailable()).isTrue();
    }

    @Test
    void saveLayout_firstSave_createsTheRowForTheCurrentUser_andUndoGoesBackToTheDefault() {
        HomescreenDto dto = service.saveLayout(new SaveLayoutRequest(null, layout(widget(WidgetType.DASHBOARDS, 0, 0))));

        ArgumentCaptor<HomescreenLayoutEntity> saved = ArgumentCaptor.forClass(HomescreenLayoutEntity.class);
        verify(layoutRepository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getUserId()).isEqualTo(USER_ID);
        assertThat(saved.getValue().getPreviousLayout()).contains("EXTERNAL_DASHBOARDS", "FAQ");
        assertThat(dto.undoAvailable()).isTrue();
    }

    @Test
    void saveLayout_invalidLayout_isABadRequest() {
        SaveLayoutRequest hidesMandatory = new SaveLayoutRequest(null, layout(new HomescreenWidget("dashboards", WidgetType.DASHBOARDS, 0, 0, 6, 4, true)));

        assertThatThrownBy(() -> service.saveLayout(hidesMandatory)).isInstanceOf(IllegalArgumentException.class);
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void resetLayout_storesTheDefault_keepsTheOldLayoutForUndo_andNeverTouchesFavourites() {
        String custom = json(layout(widget(WidgetType.FAQ, 0, 0), widget(WidgetType.DASHBOARDS, 6, 0)));
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(custom, 1)));

        HomescreenDto dto = service.resetLayout();

        assertThat(types(dto.layout())).startsWith(WidgetType.DASHBOARDS, WidgetType.EXTERNAL_DASHBOARDS);
        assertThat(dto.undoAvailable()).isTrue();
        verify(favouriteRepository, never()).deleteAll(any());
        verify(favouriteRepository, never()).delete(any());
    }

    @Test
    void undoLastSave_restoresThePreviousLayout_once() {
        HomescreenLayoutEntity entity = storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 2);
        entity.setPreviousLayout(json(layout(widget(WidgetType.DASHBOARDS, 0, 0), widget(WidgetType.FAQ, 6, 0))));
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(entity));

        HomescreenDto dto = service.undoLastSave();

        assertThat(types(dto.layout())).containsExactly(WidgetType.DASHBOARDS, WidgetType.FAQ);
        assertThat(dto.undoAvailable()).isFalse();
        assertThatThrownBy(service::undoLastSave)
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    void addFavourite_itemTheUserCannotSee_isForbidden_andNotStored() {
        assertThatThrownBy(() -> service.addFavourite(new FavouriteRequest(FavouriteItemType.DASHBOARD, DOMAIN, INSTANCE, "6")))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        verify(favouriteRepository, never()).saveAndFlush(any());
    }

    @Test
    void addFavourite_twice_returnsTheExistingFavourite() {
        HomescreenFavouriteEntity existing = favourite(FavouriteItemType.DASHBOARD, INSTANCE, "5", 0);
        given(favouriteRepository.findByUserIdAndItemTypeAndContextKeyAndInstanceNameAndRefId(USER_ID, FavouriteItemType.DASHBOARD, DOMAIN, INSTANCE, "5"))
                .willReturn(Optional.of(existing));

        FavouriteDto dto = service.addFavourite(new FavouriteRequest(FavouriteItemType.DASHBOARD, DOMAIN, INSTANCE, "5"));

        assertThat(dto.id()).isEqualTo(existing.getId());
        verify(favouriteRepository, never()).saveAndFlush(any());
    }

    @Test
    void addFavourite_ignoresTheInstanceForNonDashboardItems_andAppendsAtTheEnd() {
        given(favouriteRepository.findAllByUserIdOrderByPositionAscCreatedDateAsc(USER_ID)).willReturn(List.of(favourite(FavouriteItemType.DASHBOARD, INSTANCE, "5", 3)));

        FavouriteDto dto = service.addFavourite(new FavouriteRequest(FavouriteItemType.DOCUMENTATION, DOMAIN, "ignored", DOMAIN));

        assertThat(dto.instanceName()).isNull();
        assertThat(dto.position()).isEqualTo(4);
    }

    @Test
    void addFavourite_overTheLimit_isABadRequest() {
        given(favouriteRepository.countByUserId(USER_ID)).willReturn((long) HomescreenService.MAX_FAVOURITES);

        assertThatThrownBy(() -> service.addFavourite(new FavouriteRequest(FavouriteItemType.DOCUMENTATION, DOMAIN, null, DOMAIN)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void getHomescreen_hidesFavouritesTheUserLostAccessTo() {
        given(favouriteRepository.findAllByUserIdOrderByPositionAscCreatedDateAsc(USER_ID)).willReturn(List.of(
                favourite(FavouriteItemType.DASHBOARD, INSTANCE, "5", 0),
                favourite(FavouriteItemType.DASHBOARD, INSTANCE, "6", 1),
                favourite(FavouriteItemType.DATA_MART, null, DOMAIN, 2)));

        assertThat(service.getHomescreen().favourites()).extracting(FavouriteDto::refId).containsExactly("5");
    }

    @Test
    void removeFavourite_onlyDeletesTheCurrentUsersOwnFavourite() {
        UUID someoneElses = UUID.randomUUID();
        given(favouriteRepository.findByIdAndUserId(someoneElses, USER_ID)).willReturn(Optional.empty());

        service.removeFavourite(someoneElses);

        verify(favouriteRepository, never()).delete(any());
    }

    @Test
    void reorderFavourites_followsTheGivenOrder_ignoresForeignIds_andKeepsTheRestAfterwards() {
        HomescreenFavouriteEntity a = favourite(FavouriteItemType.DASHBOARD, INSTANCE, "5", 0);
        HomescreenFavouriteEntity b = favourite(FavouriteItemType.DOCUMENTATION, null, DOMAIN, 1);
        HomescreenFavouriteEntity c = favourite(FavouriteItemType.DATA_MART, null, DOMAIN, 2);
        given(favouriteRepository.findAllByUserIdOrderByPositionAscCreatedDateAsc(USER_ID)).willReturn(List.of(a, b, c));

        service.reorderFavourites(List.of(c.getId(), UUID.randomUUID(), a.getId()));

        assertThat(List.of(c.getPosition(), a.getPosition(), b.getPosition())).containsExactly(0, 1, 2);
    }

    @Test
    void recents_onlyDashboardsTheUserMayOpen_newestFirst_sinceTheLastClear() {
        Instant cleared = NOW.minusSeconds(3600);
        HomescreenLayoutEntity entity = storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 1);
        entity.setSettings(json(new HomescreenSettings(false, cleared)));
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(entity));
        given(recentRepository.findLatestPerDashboard(eq("jane@example.com"), any(), anyInt())).willReturn(List.of(accessLog(5), accessLog(6)));

        List<RecentItemDto> recents = service.getHomescreen().recents();

        assertThat(recents).extracting(RecentItemDto::dashboardId).containsExactly(5L);
        verify(recentRepository).findLatestPerDashboard("jane@example.com", cleared.atOffset(ZoneOffset.UTC), HomescreenService.MAX_RECENTS * 3);
    }

    @Test
    void recents_mergeDashboardsAndPortalPages_newestFirst_andHidePagesTheUserMayNoLongerSee() {
        given(accessFactory.forCurrentUser()).willReturn(access("DASHBOARDS", "DATA_MARTS"));
        DashboardAccessEntity dashboard = accessLog(5);
        dashboard.setDttm(OffsetDateTime.ofInstant(NOW.minusSeconds(600), ZoneOffset.UTC));
        given(recentRepository.findLatestPerDashboard(eq("jane@example.com"), any(), anyInt())).willReturn(List.of(dashboard));
        given(recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(eq(USER_ID), any())).willReturn(List.of(
                recentItem(FavouriteItemType.DATA_MART, DOMAIN, 60),
                recentItem(FavouriteItemType.LINEAGE, "project-a", 120),
                recentItem(FavouriteItemType.DOCUMENTATION, DOMAIN, 1200)));

        List<RecentItemDto> recents = service.getHomescreen().recents();

        assertThat(recents).extracting(RecentItemDto::type)
                .as("lineage is hidden without DATA_LINEAGE")
                .containsExactly(FavouriteItemType.DATA_MART, FavouriteItemType.DASHBOARD, FavouriteItemType.DOCUMENTATION);
        assertThat(recents.get(0).dashboardId()).isNull();
        assertThat(recents.get(0).title()).isEqualTo("DATA_MART " + DOMAIN);
        assertThat(recents.get(1).dashboardId()).isEqualTo(5L);
        assertThat(recents.get(1).title()).isEqualTo("Dashboard 5");
        assertThat(recents.get(1).refId()).isEqualTo("5");
    }

    @Test
    void recents_withoutDashboardPermission_stillShowPortalPages() {
        given(accessFactory.forCurrentUser()).willReturn(access("DATA_MARTS"));
        given(recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(eq(USER_ID), any()))
                .willReturn(List.of(recentItem(FavouriteItemType.DATA_MART, DOMAIN, 60)));

        HomescreenDto dto = service.getHomescreen();

        assertThat(dto.catalogue()).extracting(WidgetCatalogueEntryDto::type).contains(WidgetType.RECENT);
        assertThat(dto.recents()).extracting(RecentItemDto::type).containsExactly(FavouriteItemType.DATA_MART);
    }

    @Test
    void recordRecent_storesTheVisitWithTheCurrentTime_andKeepsOnlyTheNewestRows() {
        given(accessFactory.forCurrentUser()).willReturn(access("DATA_LINEAGE"));

        service.recordRecent(new RecentVisitRequest(FavouriteItemType.LINEAGE, DOMAIN, "project-a", "Project A"));

        verify(recentItemRepository).upsert(any(UUID.class), eq(USER_ID), eq("LINEAGE"), eq(DOMAIN), eq("project-a"), eq("Project A"),
                eq(OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC)), any());
        verify(recentItemRepository).deleteAllButNewest(USER_ID, HomescreenService.MAX_STORED_RECENT_ITEMS);
    }

    @Test
    void recordRecent_dashboards_areABadRequest_theyComeFromTheAccessLog() {
        for (FavouriteItemType type : List.of(FavouriteItemType.DASHBOARD, FavouriteItemType.EXTERNAL_DASHBOARD)) {
            assertThatThrownBy(() -> service.recordRecent(new RecentVisitRequest(type, DOMAIN, "5", "x")))
                    .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        }
        verify(recentItemRepository, never()).upsert(any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void recordRecent_itemTheUserCannotSee_isNotStored() {
        given(accessFactory.forCurrentUser()).willReturn(access("DASHBOARDS"));

        service.recordRecent(new RecentVisitRequest(FavouriteItemType.DATA_MART, DOMAIN, DOMAIN, "Data mart"));
        service.recordRecent(new RecentVisitRequest(FavouriteItemType.DOCUMENTATION, "other-domain", "other-domain", "Docs"));

        verify(recentItemRepository, never()).upsert(any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void recordRecent_optedOut_isNotStored() {
        HomescreenLayoutEntity entity = storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 1);
        entity.setSettings(json(new HomescreenSettings(true, null)));
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(entity));

        service.recordRecent(new RecentVisitRequest(FavouriteItemType.DOCUMENTATION, DOMAIN, DOMAIN, "Docs"));

        verify(recentItemRepository, never()).upsert(any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void recents_optedOut_areEmpty_andTheLogIsNotQueried() {
        HomescreenLayoutEntity entity = storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 1);
        entity.setSettings(json(new HomescreenSettings(true, null)));
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(entity));

        assertThat(service.getHomescreen().recents()).isEmpty();
        verify(recentRepository, never()).findLatestPerDashboard(any(), any(), anyInt());
    }

    @Test
    void clearRecents_withoutSavedLayout_createsTheRowWithTheDefaultLayout_andStoresTheCutoff() {
        HomescreenSettings settings = service.clearRecents();

        assertThat(settings.recentClearedAt()).isEqualTo(NOW);
        ArgumentCaptor<HomescreenLayoutEntity> saved = ArgumentCaptor.forClass(HomescreenLayoutEntity.class);
        verify(layoutRepository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getLayout()).contains("DASHBOARDS");
        assertThat(saved.getValue().getSettings()).contains("recentClearedAt");
        verify(recentItemRepository).deleteAllByUserId(USER_ID);
    }

    @Test
    void pinChart_addsTheChartAtAFreeSpot_keepsTheOldLayoutForUndo_andChecksTheChartBelongsToTheDashboard() {
        String before = json(layout(widget(WidgetType.DASHBOARDS, 0, 0)));
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(before, 4)));

        HomescreenDto dto = service.pinChart(new PinChartRequest(INSTANCE, 5, 10));

        verify(chartAccessGuard).assertMayRenderCharts(INSTANCE, 5, List.of(10L));
        ArgumentCaptor<HomescreenLayoutEntity> saved = ArgumentCaptor.forClass(HomescreenLayoutEntity.class);
        verify(layoutRepository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getPreviousLayout()).isEqualTo(before);
        HomescreenWidget pinned = dto.layout().widgets().get(1);
        assertThat(pinned.type()).isEqualTo(WidgetType.CHART);
        assertThat(pinned.chart()).isEqualTo(new PinnedChart(INSTANCE, 5, 10));
        assertThat(pinned.id()).matches("chart-[0-9a-f]{8}");
        assertThat(List.of(pinned.x(), pinned.y())).containsExactly(6, 0);
        assertThat(dto.catalogue()).extracting(WidgetCatalogueEntryDto::type).contains(WidgetType.CHART);
    }

    @Test
    void pinChart_withoutSavedLayout_startsFromTheDefault() {
        HomescreenDto dto = service.pinChart(new PinChartRequest(INSTANCE, 5, 10));

        assertThat(types(dto.layout())).startsWith(WidgetType.DASHBOARDS, WidgetType.EXTERNAL_DASHBOARDS).endsWith(WidgetType.CHART);
        assertThat(dto.undoAvailable()).isTrue();
    }

    @Test
    void pinChart_chartTheUserMayNotRender_isForbidden_andNothingIsStored() {
        willThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).given(chartAccessGuard).assertMayRenderCharts(INSTANCE, 5, List.of(99L));

        assertThatThrownBy(() -> service.pinChart(new PinChartRequest(INSTANCE, 5, 99))).isInstanceOf(ResponseStatusException.class);
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void pinChart_withoutDashboardPermission_isForbidden_beforeAskingSuperset() {
        given(accessFactory.forCurrentUser()).willReturn(access());

        assertThatThrownBy(() -> service.pinChart(new PinChartRequest(INSTANCE, 5, 10)))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        verify(chartAccessGuard, never()).assertMayRenderCharts(anyString(), anyLong(), any());
    }

    @Test
    void pinChart_alreadyPinned_changesNothing() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0),
                chart("c1", 5, 10, 6, 0))), 4)));

        HomescreenDto dto = service.pinChart(new PinChartRequest(INSTANCE.toUpperCase(), 5, 10));

        assertThat(types(dto.layout())).containsExactly(WidgetType.DASHBOARDS, WidgetType.CHART);
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void pinChart_overTheCap_isABadRequest() {
        List<HomescreenWidget> widgets = new ArrayList<>(List.of(widget(WidgetType.DASHBOARDS, 0, 0)));
        for (int i = 0; i < HomescreenLayoutValidator.MAX_PINNED_CHARTS; i++) {
            widgets.add(hiddenChart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(new HomescreenLayout(1, widgets)), 4)));

        assertThatThrownBy(() -> service.pinChart(new PinChartRequest(INSTANCE, 5, 10))).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("At most 8");
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void pinChart_withTheVisibleLimitReached_isABadRequest_andNothingIsStored() {
        List<HomescreenWidget> widgets = new ArrayList<>(List.of(widget(WidgetType.DASHBOARDS, 0, 0)));
        for (int i = 0; i < HomescreenLayoutValidator.DEFAULT_MAX_VISIBLE_CHARTS; i++) {
            widgets.add(chart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(new HomescreenLayout(1, widgets)), 4)));

        assertThatThrownBy(() -> service.pinChart(new PinChartRequest(INSTANCE, 5, 10))).isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("At most 4 charts can be shown");
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void saveLayout_mayMoveAPinnedChart_withoutCheckingItAgain() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0),
                chart("c1", 5, 10, 6, 0))), 4)));

        HomescreenDto moved = service.saveLayout(new SaveLayoutRequest(4L, layout(widget(WidgetType.DASHBOARDS, 0, 0), chart("c1", 5, 10, 0, 4))));

        assertThat(moved.layout().widgets().get(1).y()).isEqualTo(4);
        verify(chartAccessGuard, never()).assertMayRenderCharts(anyString(), anyLong(), any());
    }

    @Test
    void saveLayout_withANewChartTheUserMayRender_storesIt() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 4)));

        HomescreenDto dto = service.saveLayout(new SaveLayoutRequest(4L, layout(widget(WidgetType.DASHBOARDS, 0, 0), chart("c2", 5, 11, 6, 0))));

        verify(chartAccessGuard).assertMayRenderCharts(INSTANCE, 5, List.of(11L));
        ArgumentCaptor<HomescreenLayoutEntity> saved = ArgumentCaptor.forClass(HomescreenLayoutEntity.class);
        verify(layoutRepository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getLayout()).doesNotContain("refreshMinutes");
        assertThat(dto.layout().widgets().get(1).chart()).isEqualTo(new PinnedChart(INSTANCE, 5, 11));
    }

    @Test
    void getHomescreen_storedChartWithARefreshInterval_isStillRead() {
        String stored = "{\"schemaVersion\":1,\"widgets\":[{\"id\":\"dashboards\",\"type\":\"DASHBOARDS\",\"x\":0,\"y\":0,\"w\":6,\"h\":4,\"hidden\":false},"
                + "{\"id\":\"c1\",\"type\":\"CHART\",\"x\":6,\"y\":0,\"w\":6,\"h\":4,\"hidden\":false,"
                + "\"chart\":{\"instanceName\":\"" + INSTANCE + "\",\"dashboardId\":5,\"chartId\":10,\"refreshMinutes\":60}}]}";
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(stored, 4)));

        HomescreenDto dto = service.getHomescreen();

        assertThat(dto.layout().widgets().get(1).chart()).isEqualTo(new PinnedChart(INSTANCE, 5, 10));
    }

    @Test
    void getHomescreen_layoutSavedWithMoreVisibleCharts_showsOnlyTheLimit_andHidesTheRest() {
        List<HomescreenWidget> widgets = new ArrayList<>(List.of(widget(WidgetType.DASHBOARDS, 0, 0)));
        for (int i = 0; i < 6; i++) {
            widgets.add(chart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(new HomescreenLayout(1, widgets)), 4)));

        HomescreenDto dto = service.getHomescreen();

        assertThat(dto.layout().widgets()).filteredOn(w -> w.type() == WidgetType.CHART && !w.hidden()).extracting(HomescreenWidget::id)
                .containsExactly("c0", "c1", "c2", "c3");
        assertThat(dto.layout().widgets()).filteredOn(HomescreenWidget::hidden).extracting(HomescreenWidget::id).containsExactly("c4", "c5");
    }

    @Test
    void saveLayout_overTheVisibleChartLimit_isABadRequest() {
        List<HomescreenWidget> widgets = new ArrayList<>(List.of(widget(WidgetType.DASHBOARDS, 0, 0)));
        for (int i = 0; i <= HomescreenLayoutValidator.DEFAULT_MAX_VISIBLE_CHARTS; i++) {
            widgets.add(chart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 4)));

        assertThatThrownBy(() -> service.saveLayout(new SaveLayoutRequest(4L, new HomescreenLayout(1, widgets)))).isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("At most 4 charts can be shown");
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void saveLayout_withANewChartTheUserMayNotRender_isRejected_andNothingIsStored() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 4)));
        willThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).given(chartAccessGuard).assertMayRenderCharts(INSTANCE, 5, List.of(11L));
        SaveLayoutRequest request = new SaveLayoutRequest(4L, layout(widget(WidgetType.DASHBOARDS, 0, 0), chart("c2", 5, 11, 6, 0)));

        assertThatThrownBy(() -> service.saveLayout(request))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        verify(layoutRepository, never()).saveAndFlush(any());
    }

    @Test
    void saveLayout_overTheChartCap_isABadRequest() {
        List<HomescreenWidget> widgets = new ArrayList<>(List.of(widget(WidgetType.DASHBOARDS, 0, 0)));
        for (int i = 0; i <= HomescreenLayoutValidator.MAX_PINNED_CHARTS; i++) {
            widgets.add(hiddenChart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0))), 4)));

        assertThatThrownBy(() -> service.saveLayout(new SaveLayoutRequest(4L, new HomescreenLayout(1, widgets)))).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("At most 8");
    }

    @Test
    void findPinnedChart_returnsTheUsersOwnChart_and404sForUnknownOrNoLongerAccessibleCharts() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0),
                chart("c1", 5, 10, 6, 0), chart("c2", 6, 11, 0, 4))), 4)));

        assertThat(service.findPinnedChart("c1").chart()).isEqualTo(new PinnedChart(INSTANCE, 5, 10));
        for (String widgetId : List.of("c2", "dashboards", "missing")) {
            assertThatThrownBy(() -> service.findPinnedChart(widgetId)).as(widgetId)
                    .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        }
    }

    @Test
    void chartInfo_checksAccessAgain_andReturnsTheChartNameAndInstanceUrl() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0),
                chart("c1", 5, 10, 6, 0))), 4)));
        given(chartAccessGuard.assertMayRenderChart(INSTANCE, 5, 10)).willReturn(new DashboardPaletteResponse.ChartRef(10, "Revenue"));
        given(metaInfoResourceService.findInstanceUrl(ModuleType.SUPERSET, INSTANCE)).willReturn("https://superset.example.ch");

        ChartInfoDto info = service.chartInfo("c1");

        assertThat(info).isEqualTo(new ChartInfoDto("Revenue", "https://superset.example.ch/", 5, 10));
    }

    @Test
    void chartInfo_chartNoLongerOnTheDashboard_isForbidden() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0),
                chart("c1", 5, 10, 6, 0))), 4)));
        given(chartAccessGuard.assertMayRenderChart(INSTANCE, 5, 10)).willThrow(new ResponseStatusException(HttpStatus.FORBIDDEN));

        assertThatThrownBy(() -> service.chartInfo("c1"))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        verify(metaInfoResourceService, never()).findInstanceUrl(any(), anyString());
    }

    @Test
    void chartInfo_unknownInstance_isNotFound() {
        given(layoutRepository.findByUserId(USER_ID)).willReturn(Optional.of(storedEntity(json(layout(widget(WidgetType.DASHBOARDS, 0, 0),
                chart("c1", 5, 10, 6, 0))), 4)));
        given(chartAccessGuard.assertMayRenderChart(INSTANCE, 5, 10)).willReturn(new DashboardPaletteResponse.ChartRef(10, "Revenue"));

        assertThatThrownBy(() -> service.chartInfo("c1"))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    private HomescreenLayoutEntity storedEntity(String layoutJson, long version) {
        HomescreenLayoutEntity entity = new HomescreenLayoutEntity();
        entity.setId(UUID.randomUUID());
        entity.setUserId(USER_ID);
        entity.setLayout(layoutJson);
        entity.setSettings("{}");
        entity.setVersion(version);
        return entity;
    }

    private static HomescreenFavouriteEntity favourite(FavouriteItemType type, String instance, String refId, int position) {
        HomescreenFavouriteEntity entity = new HomescreenFavouriteEntity();
        entity.setId(UUID.randomUUID());
        entity.setUserId(USER_ID);
        entity.setItemType(type);
        entity.setContextKey(DOMAIN);
        entity.setInstanceName(instance);
        entity.setRefId(refId);
        entity.setPosition(position);
        return entity;
    }

    private static DashboardAccessEntity accessLog(int dashboardId) {
        DashboardAccessEntity entity = new DashboardAccessEntity();
        entity.setContextKey(DOMAIN);
        entity.setDashboardId(dashboardId);
        entity.setDashboardTitle("Dashboard " + dashboardId);
        entity.setDttm(OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC));
        return entity;
    }

    private static HomescreenRecentItemEntity recentItem(FavouriteItemType type, String refId, int secondsAgo) {
        HomescreenRecentItemEntity entity = new HomescreenRecentItemEntity();
        entity.setId(UUID.randomUUID());
        entity.setUserId(USER_ID);
        entity.setItemType(type);
        entity.setContextKey(DOMAIN);
        entity.setRefId(refId);
        entity.setTitle(type + " " + refId);
        entity.setLastAccessed(OffsetDateTime.ofInstant(NOW.minusSeconds(secondsAgo), ZoneOffset.UTC));
        return entity;
    }

    private String json(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
