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

import ch.bedag.dap.hellodata.portal.homescreen.data.HomescreenLayout;
import ch.bedag.dap.hellodata.portal.homescreen.data.HomescreenWidget;
import ch.bedag.dap.hellodata.portal.homescreen.data.PinnedChart;
import ch.bedag.dap.hellodata.portal.homescreen.data.WidgetType;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.*;
import static org.assertj.core.api.Assertions.assertThat;

class HomescreenLayoutsTest {

    private static final int MAX_VISIBLE = HomescreenLayoutValidator.DEFAULT_MAX_VISIBLE_CHARTS;

    @Test
    void defaultLayout_isTodaysHomeTilesInTodaysOrder_twoPerRow() {
        HomescreenLayout layout = HomescreenLayouts.defaultLayout(access("DASHBOARDS", "DATA_MARTS", "DATA_LINEAGE"));

        assertThat(types(layout)).containsExactly(WidgetType.DASHBOARDS, WidgetType.EXTERNAL_DASHBOARDS, WidgetType.DATA_MARTS,
                WidgetType.LINEAGE, WidgetType.FAQ, WidgetType.DOCUMENTATION);
        assertThat(layout.widgets()).extracting(HomescreenWidget::x).containsExactly(0, 6, 0, 6, 0, 6);
        assertThat(layout.widgets()).extracting(HomescreenWidget::y).containsExactly(0, 0, 4, 4, 8, 8);
        assertThat(layout.widgets()).noneMatch(HomescreenWidget::hidden);
    }

    @Test
    void defaultLayout_leavesOutTilesTheUserHasNoPermissionFor_likeTodaysHome() {
        HomescreenLayout layout = HomescreenLayouts.defaultLayout(access("DASHBOARDS"));

        assertThat(types(layout)).containsExactly(WidgetType.DASHBOARDS, WidgetType.EXTERNAL_DASHBOARDS, WidgetType.FAQ, WidgetType.DOCUMENTATION);
    }

    @Test
    void defaultLayout_withoutTheDashboardsPermission_hasNoDashboardWidgets_likeTheMenu() {
        HomescreenLayout layout = HomescreenLayouts.defaultLayout(access());

        assertThat(types(layout)).containsExactly(WidgetType.FAQ, WidgetType.DOCUMENTATION);
    }

    @Test
    void defaultLayout_userWithoutDataDomain_isEmpty_soThePermissionMissingCardIsShown() {
        assertThat(HomescreenLayouts.defaultLayout(noDataDomain()).widgets()).isEmpty();
    }

    @Test
    void forDisplay_dropsWidgetsTheUserLostAccessTo_andRestoresMandatoryWidgets() {
        HomescreenLayout stored = layout(
                new HomescreenWidget("dashboards", WidgetType.DASHBOARDS, 0, 0, 6, 4, true),
                widget(WidgetType.DATA_MARTS, 6, 0),
                widget(WidgetType.FAQ, 0, 4));

        HomescreenLayout shown = HomescreenLayouts.forDisplay(stored, access("DASHBOARDS"), MAX_VISIBLE);

        assertThat(types(shown)).containsExactly(WidgetType.DASHBOARDS, WidgetType.FAQ);
        assertThat(shown.widgets().get(0).hidden()).isFalse();
    }

    @Test
    void forDisplay_appendsAMissingMandatoryWidgetBelowTheVisibleOnes() {
        HomescreenLayout shown = HomescreenLayouts.forDisplay(layout(widget(WidgetType.FAQ, 0, 4)), access("DASHBOARDS"), MAX_VISIBLE);

        assertThat(types(shown)).containsExactly(WidgetType.FAQ, WidgetType.DASHBOARDS);
        assertThat(shown.widgets().get(1).y()).isEqualTo(8);
        assertThat(Set.copyOf(types(shown))).doesNotContain(WidgetType.DATA_MARTS);
    }

    @Test
    void forDisplay_dropsPinnedChartsOfDashboardsTheUserCanNoLongerOpen() {
        HomescreenLayout stored = layout(widget(WidgetType.DASHBOARDS, 0, 0), chart("kept", 5, 10, 6, 0), chart("lost", 6, 11, 0, 4));

        HomescreenLayout shown = HomescreenLayouts.forDisplay(stored, access("DASHBOARDS"), MAX_VISIBLE);

        assertThat(shown.widgets()).extracting(HomescreenWidget::id).containsExactly("dashboards", "kept");
        assertThat(shown.widgets().get(1).chart()).isEqualTo(new PinnedChart(INSTANCE, 5, 10));
    }

    @Test
    void forDisplay_hidesTheChartsBeyondTheVisibleLimit_fromTheTopThenLeft() {
        HomescreenLayout stored = layout(widget(WidgetType.DASHBOARDS, 0, 0),
                chart("row2-right", 5, 13, 6, 4), chart("row1", 5, 10, 6, 0), chart("row2-left", 5, 12, 0, 4),
                chart("row3", 5, 14, 0, 8), chart("row4", 5, 15, 0, 12), hiddenChart("was-hidden", 5, 16, 6, 8));

        HomescreenLayout shown = HomescreenLayouts.forDisplay(stored, access("DASHBOARDS"), 4);

        assertThat(shown.widgets()).filteredOn(w -> w.type() == WidgetType.CHART && !w.hidden()).extracting(HomescreenWidget::id)
                .containsExactlyInAnyOrder("row1", "row2-left", "row2-right", "row3");
        assertThat(shown.widgets()).filteredOn(HomescreenWidget::hidden).extracting(HomescreenWidget::id)
                .containsExactlyInAnyOrder("row4", "was-hidden");
        assertThat(shown.widgets()).hasSize(stored.widgets().size());
    }

    @Test
    void withPinnedChart_placesTheChartAtTheFirstFreeSpot_leavingTheOtherWidgetsAlone() {
        HomescreenLayout before = layout(widget(WidgetType.DASHBOARDS, 0, 0), widget(WidgetType.FAQ, 0, 4), new HomescreenWidget("lineage", WidgetType.LINEAGE, 6, 0, 6, 4, true));

        HomescreenLayout after = HomescreenLayouts.withPinnedChart(before, new PinnedChart(INSTANCE, 5, 10), "chart-1");

        HomescreenWidget pinned = after.widgets().get(3);
        assertThat(after.widgets().subList(0, 3)).isEqualTo(before.widgets());
        assertThat(pinned.type()).isEqualTo(WidgetType.CHART);
        // the hidden lineage widget does not block the free spot next to the dashboards
        assertThat(List.of(pinned.x(), pinned.y(), pinned.w(), pinned.h())).containsExactly(6, 0, 6, 4);
    }

    @Test
    void withPinnedChart_onAFullRow_goesBelow() {
        HomescreenLayout before = layout(widget(WidgetType.DASHBOARDS, 0, 0), widget(WidgetType.FAQ, 6, 0));

        HomescreenWidget pinned = HomescreenLayouts.withPinnedChart(before, new PinnedChart(INSTANCE, 5, 10), "chart-1").widgets().get(2);

        assertThat(List.of(pinned.x(), pinned.y())).containsExactly(0, 4);
    }
}
