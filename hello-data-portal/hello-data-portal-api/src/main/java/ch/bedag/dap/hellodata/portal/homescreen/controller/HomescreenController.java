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

import ch.bedag.dap.hellodata.portal.homescreen.data.*;
import ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenChartPreviewService;
import ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** The authenticated user's own homescreen. There is no user id in any path: every call acts on the caller only. */
@RestController
@RequiredArgsConstructor
@RequestMapping("/homescreen")
public class HomescreenController {

    private final HomescreenService homescreenService;
    private final HomescreenChartPreviewService chartPreviewService;

    @GetMapping
    public HomescreenDto getHomescreen() {
        return homescreenService.getHomescreen();
    }

    @PutMapping("/layout")
    public HomescreenDto saveLayout(@Valid @RequestBody SaveLayoutRequest request) {
        return homescreenService.saveLayout(request);
    }

    @PostMapping("/layout/reset")
    public HomescreenDto resetLayout() {
        return homescreenService.resetLayout();
    }

    @PostMapping("/layout/undo")
    public HomescreenDto undoLastSave() {
        return homescreenService.undoLastSave();
    }

    @PostMapping("/charts")
    public HomescreenDto pinChart(@Valid @RequestBody PinChartRequest request) {
        return homescreenService.pinChart(request);
    }

    /**
     * What the homescreen needs to show one pinned chart live from Superset (name, instance URL, ids), after checking
     * again that the user may open it. Never cached by the browser: permissions can change.
     */
    @GetMapping("/charts/{widgetId}")
    public ResponseEntity<ChartInfoDto> chartInfo(@PathVariable @Pattern(regexp = "[A-Za-z0-9_-]{1,64}") String widgetId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(homescreenService.chartInfo(widgetId));
    }

    /**
     * Image of one pinned chart, kept until the homescreen shows charts live (then removed). Never cached by the
     * browser: data, permissions and RLS can change. With a size, the chart is rendered for that size instead of the
     * stored one, so the edit mode can show a resized chart before the save.
     */
    @GetMapping("/charts/{widgetId}/preview")
    public ResponseEntity<ChartPreviewDto> chartPreview(@PathVariable @Pattern(regexp = "[A-Za-z0-9_-]{1,64}") String widgetId,
                                                         @RequestParam(required = false) WidgetSize size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(chartPreviewService.preview(widgetId, size));
    }

    @PostMapping("/favourites")
    public FavouriteDto addFavourite(@Valid @RequestBody FavouriteRequest request) {
        return homescreenService.addFavourite(request);
    }

    @DeleteMapping("/favourites/{favouriteId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeFavourite(@PathVariable UUID favouriteId) {
        homescreenService.removeFavourite(favouriteId);
    }

    @PutMapping("/favourites/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reorderFavourites(@RequestBody @NotNull @Size(max = 200) List<@NotNull UUID> orderedIds) {
        homescreenService.reorderFavourites(orderedIds);
    }

    /** Records that the user opened a data mart, lineage project or documentation; dashboards come from the Superset access log. */
    @PostMapping("/recent")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void recordRecent(@Valid @RequestBody RecentVisitRequest request) {
        homescreenService.recordRecent(request);
    }

    @DeleteMapping("/recent")
    public HomescreenSettings clearRecents() {
        return homescreenService.clearRecents();
    }

    @PatchMapping("/settings")
    public HomescreenSettings updateSettings(@Valid @RequestBody UpdateSettingsRequest request) {
        return homescreenService.updateSettings(request);
    }
}
