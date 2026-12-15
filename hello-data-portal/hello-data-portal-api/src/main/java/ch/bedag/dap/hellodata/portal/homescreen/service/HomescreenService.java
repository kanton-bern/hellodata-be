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
import ch.bedag.dap.hellodata.commons.security.SecurityUtils;
import ch.bedag.dap.hellodata.commons.sidecars.modules.ModuleType;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.screenshot.DashboardPaletteResponse;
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
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import lombok.extern.log4j.Log4j2;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Personal homescreen: layout (US-04..07, US-14), favourites (US-01) and recently used dashboards and portal pages (US-09).
 * All data is scoped to the authenticated user; every read is filtered through {@link HomescreenAccess}.
 */
@Log4j2
@Service
public class HomescreenService {

    static final int MAX_FAVOURITES = 100;
    static final int MAX_RECENTS = 10;
    static final Duration RECENT_WINDOW = Duration.ofDays(90);
    /** Portal pages kept per user; older visits are deleted when a new one is recorded. */
    static final int MAX_STORED_RECENT_ITEMS = 50;
    /** Dashboards come from the Superset access log, not from {@link #recordRecent}. */
    private static final Set<FavouriteItemType> RECORDABLE_RECENT_TYPES = EnumSet.of(FavouriteItemType.DATA_MART, FavouriteItemType.LINEAGE,
            FavouriteItemType.DOCUMENTATION);

    private final HomescreenLayoutRepository layoutRepository;
    private final HomescreenFavouriteRepository favouriteRepository;
    private final HomescreenRecentRepository recentRepository;
    private final HomescreenRecentItemRepository recentItemRepository;
    private final HomescreenAccessFactory accessFactory;
    private final ChartAccessGuard chartAccessGuard;
    private final MetaInfoResourceService metaInfoResourceService;
    private final int maxVisibleCharts;
    private final ObjectMapper objectMapper;
    private final ObjectReader layoutReader;
    private final Clock clock;

    public HomescreenService(HomescreenLayoutRepository layoutRepository, HomescreenFavouriteRepository favouriteRepository, HomescreenRecentRepository recentRepository,
                             HomescreenRecentItemRepository recentItemRepository, HomescreenAccessFactory accessFactory, ChartAccessGuard chartAccessGuard, MetaInfoResourceService metaInfoResourceService,
                             @Value("${hello-data.homescreen.max-visible-charts:" + HomescreenLayoutValidator.DEFAULT_MAX_VISIBLE_CHARTS + "}") int maxVisibleCharts,
                             ObjectMapper objectMapper, Optional<Clock> clock) {
        this.layoutRepository = layoutRepository;
        this.favouriteRepository = favouriteRepository;
        this.recentRepository = recentRepository;
        this.recentItemRepository = recentItemRepository;
        this.accessFactory = accessFactory;
        this.chartAccessGuard = chartAccessGuard;
        this.metaInfoResourceService = metaInfoResourceService;
        this.maxVisibleCharts = maxVisibleCharts;
        this.objectMapper = objectMapper;
        // a widget type removed from the catalogue must not break the stored layout; it is dropped on read
        this.layoutReader = objectMapper.readerFor(HomescreenLayout.class).with(DeserializationFeature.READ_UNKNOWN_ENUM_VALUES_AS_NULL)
                .without(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        this.clock = clock.orElse(Clock.systemUTC());
    }

    @Transactional(readOnly = true)
    public HomescreenDto getHomescreen() {
        HomescreenAccess access = accessFactory.forCurrentUser();
        return toDto(layoutRepository.findByUserId(SecurityUtils.getCurrentUserId()).orElse(null), access);
    }

    @Transactional
    public HomescreenDto saveLayout(SaveLayoutRequest request) {
        HomescreenAccess access = accessFactory.forCurrentUser();
        HomescreenLayout layout = HomescreenLayouts.withoutUnusable(request.layout(), access);
        HomescreenLayoutValidator.validate(layout, requiredTypes(access), maxVisibleCharts);
        HomescreenLayoutEntity entity = layoutRepository.findByUserId(SecurityUtils.getCurrentUserId()).orElse(null);
        Long currentVersion = entity == null ? null : entity.getVersion();
        if (!Objects.equals(currentVersion, request.version())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The homescreen was changed in another window. Reload it before saving.");
        }
        requireNewChartsAllowed(layout, entity == null ? null : readLayout(entity), access);
        if (entity == null) {
            // the first customisation replaces the default the user saw, so undo brings that one back
            entity = newEntity();
            entity.setPreviousLayout(write(HomescreenLayouts.defaultLayout(access)));
        } else {
            entity.setPreviousLayout(entity.getLayout());
        }
        entity.setLayout(write(new HomescreenLayout(HomescreenLayout.CURRENT_SCHEMA_VERSION, layout.widgets())));
        entity.setSchemaVersion(HomescreenLayout.CURRENT_SCHEMA_VERSION);
        return toDto(layoutRepository.saveAndFlush(entity), access);
    }

    /** Back to the default layout (US-14). Favourites are kept; the replaced layout can be restored with {@link #undoLastSave()}. */
    @Transactional
    public HomescreenDto resetLayout() {
        HomescreenAccess access = accessFactory.forCurrentUser();
        HomescreenLayoutEntity entity = layoutRepository.findByUserId(SecurityUtils.getCurrentUserId()).orElse(null);
        if (entity == null) {
            return toDto(null, access);
        }
        entity.setPreviousLayout(entity.getLayout());
        entity.setLayout(write(HomescreenLayouts.defaultLayout(access)));
        entity.setSchemaVersion(HomescreenLayout.CURRENT_SCHEMA_VERSION);
        return toDto(layoutRepository.saveAndFlush(entity), access);
    }

    /** Restores the layout that was replaced by the last save or reset. One step only (D7). */
    @Transactional
    public HomescreenDto undoLastSave() {
        HomescreenAccess access = accessFactory.forCurrentUser();
        HomescreenLayoutEntity entity = layoutRepository.findByUserId(SecurityUtils.getCurrentUserId())
                .filter(e -> e.getPreviousLayout() != null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "There is no previous homescreen layout to restore."));
        entity.setLayout(entity.getPreviousLayout());
        entity.setPreviousLayout(null);
        return toDto(layoutRepository.saveAndFlush(entity), access);
    }

    /**
     * Pins a chart (US-02). The chart must be on a dashboard the user may open (D11). It is placed
     * at the first free spot; pinning a chart that is already pinned changes nothing.
     */
    @Transactional
    public HomescreenDto pinChart(PinChartRequest request) {
        HomescreenAccess access = accessFactory.forCurrentUser();
        PinnedChart chart = request.toPinnedChart();
        requireMayPin(chart, access);
        HomescreenLayoutEntity entity = layoutRepository.findByUserId(SecurityUtils.getCurrentUserId()).orElse(null);
        HomescreenLayout stored = entity == null ? null : readLayout(entity);
        HomescreenLayout current = stored == null ? HomescreenLayouts.defaultLayout(access) : HomescreenLayouts.forDisplay(stored, access, maxVisibleCharts);
        List<PinnedChart> pinned = pinnedCharts(current);
        if (pinned.stream().anyMatch(chart::sameAs)) {
            return toDto(entity, access);
        }
        if (pinned.size() >= HomescreenLayoutValidator.MAX_PINNED_CHARTS) {
            throw new IllegalArgumentException("At most " + HomescreenLayoutValidator.MAX_PINNED_CHARTS + " charts can be pinned. Remove one from the homescreen first.");
        }
        long visibleCharts = current.widgets().stream().filter(w -> w.type() == WidgetType.CHART && !w.hidden()).count();
        if (visibleCharts >= maxVisibleCharts) {
            throw new IllegalArgumentException("At most " + maxVisibleCharts + " charts can be shown on the homescreen. Hide or remove one first.");
        }
        HomescreenLayout updated = HomescreenLayouts.withPinnedChart(current, chart, "chart-" + UUID.randomUUID().toString().substring(0, 8));
        HomescreenLayoutValidator.validate(updated, requiredTypes(access), maxVisibleCharts);
        if (entity == null) {
            entity = newEntity();
            entity.setPreviousLayout(write(HomescreenLayouts.defaultLayout(access)));
        } else {
            entity.setPreviousLayout(entity.getLayout());
        }
        entity.setLayout(write(updated));
        entity.setSchemaVersion(HomescreenLayout.CURRENT_SCHEMA_VERSION);
        return toDto(layoutRepository.saveAndFlush(entity), access);
    }

    /** The pinned chart widget with this id, if the user may still see it; 404 otherwise. */
    @Transactional(readOnly = true)
    public HomescreenWidget findPinnedChart(String widgetId) {
        HomescreenAccess access = accessFactory.forCurrentUser();
        return layoutRepository.findByUserId(SecurityUtils.getCurrentUserId())
                .map(this::readLayout)
                .flatMap(layout -> layout.widgets().stream()
                        .filter(w -> w != null && w.type() == WidgetType.CHART && w.chart() != null && w.id().equals(widgetId))
                        .findFirst())
                .filter(access::mayUse)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No such pinned chart"));
    }

    /**
     * What the homescreen needs to load one pinned chart live from Superset (US-02). Checks again that the user may
     * open the dashboard and that the chart is on it (D11); 404 when the widget is gone or the instance is unknown.
     */
    public ChartInfoDto chartInfo(String widgetId) {
        PinnedChart chart = findPinnedChart(widgetId).chart();
        DashboardPaletteResponse.ChartRef ref = chartAccessGuard.assertMayRenderChart(chart.instanceName(), chart.dashboardId(), chart.chartId());
        String instanceUrl = metaInfoResourceService.findInstanceUrl(ModuleType.SUPERSET, chart.instanceName());
        if (instanceUrl == null || instanceUrl.isBlank()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown Superset instance");
        }
        return new ChartInfoDto(ref == null ? null : ref.getName(), instanceUrl.endsWith("/") ? instanceUrl : instanceUrl + "/", chart.dashboardId(), chart.chartId());
    }

    @Transactional
    public FavouriteDto addFavourite(FavouriteRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        String instanceName = request.type() == FavouriteItemType.DASHBOARD ? request.instanceName() : null;
        HomescreenAccess access = accessFactory.forCurrentUser();
        if (!access.maySee(request.type(), request.contextKey(), instanceName, request.refId())) {
            log.warn("User {} tried to add a favourite without access: {} {}/{}/{}", SecurityUtils.getCurrentUserEmail(), request.type(), request.contextKey(), instanceName,
                    request.refId());
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No access to the requested item");
        }
        Optional<HomescreenFavouriteEntity> existing =
                favouriteRepository.findByUserIdAndItemTypeAndContextKeyAndInstanceNameAndRefId(userId, request.type(), request.contextKey(), instanceName, request.refId());
        if (existing.isPresent()) {
            return toDto(existing.get());
        }
        if (favouriteRepository.countByUserId(userId) >= MAX_FAVOURITES) {
            throw new IllegalArgumentException("A user can have at most " + MAX_FAVOURITES + " favourites");
        }
        HomescreenFavouriteEntity entity = new HomescreenFavouriteEntity();
        entity.setUserId(userId);
        entity.setItemType(request.type());
        entity.setContextKey(request.contextKey());
        entity.setInstanceName(instanceName);
        entity.setRefId(request.refId());
        entity.setPosition(favouriteRepository.findAllByUserIdOrderByPositionAscCreatedDateAsc(userId).stream()
                .mapToInt(HomescreenFavouriteEntity::getPosition).max().orElse(-1) + 1);
        return toDto(favouriteRepository.saveAndFlush(entity));
    }

    @Transactional
    public void removeFavourite(UUID favouriteId) {
        favouriteRepository.findByIdAndUserId(favouriteId, SecurityUtils.getCurrentUserId()).ifPresent(favouriteRepository::delete);
    }

    /** Positions follow the given order; ids that are not the user's favourites are ignored. */
    @Transactional
    public void reorderFavourites(List<UUID> orderedIds) {
        Map<UUID, HomescreenFavouriteEntity> own = favouriteRepository.findAllByUserIdOrderByPositionAscCreatedDateAsc(SecurityUtils.getCurrentUserId()).stream()
                .collect(Collectors.toMap(HomescreenFavouriteEntity::getId, f -> f));
        int position = 0;
        for (UUID id : new LinkedHashSet<>(orderedIds)) {
            HomescreenFavouriteEntity favourite = own.remove(id);
            if (favourite != null) {
                favourite.setPosition(position++);
            }
        }
        for (HomescreenFavouriteEntity rest : own.values()) {
            rest.setPosition(position++);
        }
    }

    /**
     * Records that the user opened a data mart, lineage project or documentation (US-09). Nothing is stored when
     * the user turned "recently used" off or may not see the item.
     */
    @Transactional
    public void recordRecent(RecentVisitRequest request) {
        if (!RECORDABLE_RECENT_TYPES.contains(request.type())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only data marts, lineage and documentation are recorded; dashboards come from the access log");
        }
        UUID userId = SecurityUtils.getCurrentUserId();
        HomescreenSettings settings = layoutRepository.findByUserId(userId).map(this::readSettings).orElse(HomescreenSettings.defaults());
        if (settings.recentOptOut()) {
            return;
        }
        HomescreenAccess access = accessFactory.forCurrentUser();
        if (!access.maySee(request.type(), request.contextKey(), null, request.refId())) {
            return;
        }
        recentItemRepository.upsert(UUID.randomUUID(), userId, request.type().name(), request.contextKey(), request.refId(), request.title(),
                OffsetDateTime.ofInstant(Instant.now(clock), ZoneOffset.UTC), SecurityUtils.getCurrentUsername());
        recentItemRepository.deleteAllButNewest(userId, MAX_STORED_RECENT_ITEMS);
    }

    /**
     * Hides the access history up to now (US-09) and deletes the recorded portal pages. The shared dashboard_access
     * log itself is never deleted.
     */
    @Transactional
    public HomescreenSettings clearRecents() {
        recentItemRepository.deleteAllByUserId(SecurityUtils.getCurrentUserId());
        return updateSettings(current -> new HomescreenSettings(current.recentOptOut(), Instant.now(clock)));
    }

    @Transactional
    public HomescreenSettings updateSettings(UpdateSettingsRequest request) {
        return updateSettings(current -> new HomescreenSettings(request.recentOptOut(), current.recentClearedAt()));
    }

    private HomescreenSettings updateSettings(java.util.function.UnaryOperator<HomescreenSettings> change) {
        HomescreenLayoutEntity entity = layoutRepository.findByUserId(SecurityUtils.getCurrentUserId()).orElse(null);
        if (entity == null) {
            entity = newEntity();
            entity.setLayout(write(HomescreenLayouts.defaultLayout(accessFactory.forCurrentUser())));
            entity.setSchemaVersion(HomescreenLayout.CURRENT_SCHEMA_VERSION);
        }
        HomescreenSettings settings = change.apply(readSettings(entity));
        entity.setSettings(write(settings));
        layoutRepository.saveAndFlush(entity);
        return settings;
    }

    private HomescreenDto toDto(HomescreenLayoutEntity entity, HomescreenAccess access) {
        HomescreenLayout stored = entity == null ? null : readLayout(entity);
        HomescreenLayout layout = stored == null ? HomescreenLayouts.defaultLayout(access) : HomescreenLayouts.forDisplay(stored, access, maxVisibleCharts);
        HomescreenSettings settings = entity == null ? HomescreenSettings.defaults() : readSettings(entity);
        List<WidgetCatalogueEntryDto> catalogue = Arrays.stream(WidgetType.values()).filter(access::mayUse).map(WidgetCatalogueEntryDto::of).toList();
        return new HomescreenDto(layout, entity == null ? null : entity.getVersion(), stored != null, entity != null && entity.getPreviousLayout() != null,
                catalogue, favourites(access), recents(access, settings), settings, maxVisibleCharts);
    }

    private List<FavouriteDto> favourites(HomescreenAccess access) {
        return favouriteRepository.findAllByUserIdOrderByPositionAscCreatedDateAsc(SecurityUtils.getCurrentUserId()).stream()
                .filter(f -> access.maySee(f.getItemType(), f.getContextKey(), f.getInstanceName(), f.getRefId()))
                .map(HomescreenService::toDto)
                .toList();
    }

    private List<RecentItemDto> recents(HomescreenAccess access, HomescreenSettings settings) {
        if (settings.recentOptOut() || !access.mayUse(WidgetType.RECENT)) {
            return List.of();
        }
        Instant since = Instant.now(clock).minus(RECENT_WINDOW);
        if (settings.recentClearedAt() != null && settings.recentClearedAt().isAfter(since)) {
            since = settings.recentClearedAt();
        }
        OffsetDateTime sinceUtc = since.atOffset(ZoneOffset.UTC);
        List<DashboardAccessEntity> latest = recentRepository.findLatestPerDashboard(SecurityUtils.getCurrentUserEmail(), sinceUtc, MAX_RECENTS * 3);
        List<RecentItemDto> dashboards = latest.stream()
                .filter(a -> a.getDashboardId() != null && access.dashboards().containsInContext(a.getContextKey(), a.getDashboardId()))
                .limit(MAX_RECENTS)
                .map(a -> RecentItemDto.dashboard(a.getContextKey(), a.getDashboardId(), a.getDashboardTitle(), a.getDashboardSlug(), a.getDttm()))
                .toList();
        List<RecentItemDto> portalItems = recentItemRepository.findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(SecurityUtils.getCurrentUserId(), sinceUtc)
                .stream()
                .filter(r -> access.maySee(r.getItemType(), r.getContextKey(), null, r.getRefId()))
                .limit(MAX_RECENTS)
                .map(HomescreenService::toDto)
                .toList();
        return java.util.stream.Stream.concat(dashboards.stream(), portalItems.stream())
                .sorted(Comparator.comparing(RecentItemDto::lastAccessed, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(MAX_RECENTS)
                .toList();
    }

    /** A save may move, resize or remove pinned charts; every chart that is not stored yet passes the same checks as {@link #pinChart}. */
    private void requireNewChartsAllowed(HomescreenLayout layout, HomescreenLayout stored, HomescreenAccess access) {
        List<PinnedChart> pinned = stored == null ? List.of() : pinnedCharts(stored);
        for (PinnedChart chart : pinnedCharts(layout)) {
            if (pinned.stream().noneMatch(chart::sameAs)) {
                requireMayPin(chart, access);
            }
        }
    }

    /** The checks for a chart that is new on the homescreen (D11): chart permission and the user may open it. */
    private void requireMayPin(PinnedChart chart, HomescreenAccess access) {
        if (!access.mayUse(WidgetType.CHART)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Charts cannot be pinned without access to dashboards");
        }
        chartAccessGuard.assertMayRenderCharts(chart.instanceName(), chart.dashboardId(), List.of(chart.chartId()));
    }

    private static List<PinnedChart> pinnedCharts(HomescreenLayout layout) {
        return layout.widgets().stream().filter(w -> w != null && w.type() == WidgetType.CHART && w.chart() != null).map(HomescreenWidget::chart).toList();
    }

    private static Set<WidgetType> requiredTypes(HomescreenAccess access) {
        return Arrays.stream(WidgetType.values()).filter(t -> t.mandatory() && access.mayUse(t)).collect(Collectors.toSet());
    }

    private static FavouriteDto toDto(HomescreenFavouriteEntity entity) {
        return new FavouriteDto(entity.getId(), entity.getItemType(), entity.getContextKey(), entity.getInstanceName(), entity.getRefId(), entity.getPosition());
    }

    private static RecentItemDto toDto(HomescreenRecentItemEntity entity) {
        return RecentItemDto.portalItem(entity.getItemType(), entity.getContextKey(), entity.getRefId(), entity.getTitle(), entity.getLastAccessed());
    }

    private HomescreenLayoutEntity newEntity() {
        HomescreenLayoutEntity entity = new HomescreenLayoutEntity();
        entity.setUserId(SecurityUtils.getCurrentUserId());
        entity.setSettings(write(HomescreenSettings.defaults()));
        return entity;
    }

    /** Null when the stored layout cannot be read; the caller then shows the default layout. */
    private HomescreenLayout readLayout(HomescreenLayoutEntity entity) {
        try {
            HomescreenLayout layout = layoutReader.readValue(entity.getLayout());
            if (layout == null || layout.widgets() == null || layout.schemaVersion() > HomescreenLayout.CURRENT_SCHEMA_VERSION) {
                throw new IllegalStateException("unsupported layout document");
            }
            return layout;
        } catch (Exception e) { //NOSONAR a broken layout must never break the homescreen
            log.warn("Stored homescreen layout of user {} cannot be read, showing the default layout: {}", entity.getUserId(), e.getMessage());
            return null;
        }
    }

    private HomescreenSettings readSettings(HomescreenLayoutEntity entity) {
        try {
            HomescreenSettings settings = objectMapper.readValue(entity.getSettings(), HomescreenSettings.class);
            return settings == null ? HomescreenSettings.defaults() : settings;
        } catch (Exception e) { //NOSONAR
            log.warn("Stored homescreen settings of user {} cannot be read, using defaults: {}", entity.getUserId(), e.getMessage());
            return HomescreenSettings.defaults();
        }
    }

    private String write(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialise homescreen document", e);
        }
    }
}
