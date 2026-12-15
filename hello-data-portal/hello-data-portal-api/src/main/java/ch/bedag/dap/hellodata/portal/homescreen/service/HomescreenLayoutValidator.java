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
import ch.bedag.dap.hellodata.portal.homescreen.data.WidgetSize;
import ch.bedag.dap.hellodata.portal.homescreen.data.WidgetType;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/** Server side rules for a layout the user saves. Violations are client errors (400). */
public final class HomescreenLayoutValidator {

    static final int MAX_WIDGETS = 30;
    static final int MAX_ROW = 500;
    /** Pinned charts in total, hidden ones included. */
    public static final int MAX_PINNED_CHARTS = 8;
    /** Default for visible charts: each one loads a live Superset chart on every home visit. */
    public static final int DEFAULT_MAX_VISIBLE_CHARTS = 4;
    private static final Pattern WIDGET_ID = Pattern.compile("[A-Za-z0-9_-]{1,64}");

    private HomescreenLayoutValidator() {
    }

    /**
     * @param requiredTypes    mandatory widget types the user may use; each must be present and visible
     * @param maxVisibleCharts how many charts may be shown at once; more may be pinned when hidden
     */
    public static void validate(HomescreenLayout layout, Set<WidgetType> requiredTypes, int maxVisibleCharts) {
        List<HomescreenWidget> widgets = layout.widgets();
        require(widgets != null, "Layout has no widget list");
        require(widgets.size() <= MAX_WIDGETS, "Layout has more than " + MAX_WIDGETS + " widgets");
        Set<String> ids = new HashSet<>();
        Set<WidgetType> types = new HashSet<>();
        for (HomescreenWidget widget : widgets) {
            require(widget != null && widget.type() != null, "Widget type is missing or unknown");
            require(widget.id() != null && WIDGET_ID.matcher(widget.id()).matches(), "Widget id is invalid");
            require(ids.add(widget.id()), "Widget id is used twice: " + widget.id());
            require(types.add(widget.type()) || widget.type().repeatable(), "Widget type is used twice: " + widget.type());
            requireChartConfig(widget);
            WidgetSize size = WidgetSize.of(widget.w(), widget.h());
            require(size != null && widget.type().allowedSizes().contains(size), "Widget size is not allowed: " + widget.w() + "x" + widget.h());
            require(widget.x() >= 0 && widget.x() + widget.w() <= HomescreenLayouts.GRID_COLUMNS, "Widget is outside the grid: " + widget.id());
            require(widget.y() >= 0 && widget.y() <= MAX_ROW, "Widget is outside the grid: " + widget.id());
            require(!(widget.type().mandatory() && widget.hidden()), "Widget cannot be hidden: " + widget.type());
        }
        List<PinnedChart> charts = widgets.stream().filter(w -> w.type() == WidgetType.CHART).map(HomescreenWidget::chart).toList();
        require(charts.size() <= MAX_PINNED_CHARTS, "At most " + MAX_PINNED_CHARTS + " charts can be pinned");
        long visibleCharts = widgets.stream().filter(w -> w.type() == WidgetType.CHART && !w.hidden()).count();
        require(visibleCharts <= maxVisibleCharts, "At most " + maxVisibleCharts + " charts can be shown on the homescreen");
        for (int i = 0; i < charts.size(); i++) {
            for (int j = i + 1; j < charts.size(); j++) {
                require(!charts.get(i).sameAs(charts.get(j)), "Chart is pinned twice: " + charts.get(i).chartId());
            }
        }
        for (WidgetType type : requiredTypes) {
            require(types.contains(type), "Widget cannot be removed: " + type);
        }
        requireNoOverlap(widgets);
    }

    private static void requireChartConfig(HomescreenWidget widget) {
        if (widget.type() != WidgetType.CHART) {
            require(widget.chart() == null, "Only chart widgets have a chart: " + widget.id());
            return;
        }
        PinnedChart chart = widget.chart();
        require(chart != null && chart.instanceName() != null && !chart.instanceName().isBlank() && chart.instanceName().length() <= 255
                && chart.dashboardId() > 0 && chart.chartId() > 0, "Chart widget has no valid chart: " + widget.id());
    }

    private static void requireNoOverlap(List<HomescreenWidget> widgets) {
        List<HomescreenWidget> visible = widgets.stream().filter(w -> !w.hidden()).toList();
        for (int i = 0; i < visible.size(); i++) {
            for (int j = i + 1; j < visible.size(); j++) {
                HomescreenWidget a = visible.get(i);
                HomescreenWidget b = visible.get(j);
                boolean overlap = a.x() < b.x() + b.w() && b.x() < a.x() + a.w() && a.y() < b.y() + b.h() && b.y() < a.y() + a.h();
                require(!overlap, "Widgets overlap: " + a.id() + ", " + b.id());
            }
        }
    }

    private static void require(boolean condition, String message) {
        if (!condition) {
            throw new IllegalArgumentException(message);
        }
    }
}
