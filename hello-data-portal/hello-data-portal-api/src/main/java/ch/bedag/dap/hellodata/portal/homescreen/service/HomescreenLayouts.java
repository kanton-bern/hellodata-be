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

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Default layout and permission sanitising. */
public final class HomescreenLayouts {

    public static final int GRID_COLUMNS = 12;

    /** Today's home tiles, in today's order, two per row (regression contract D15). */
    static final List<WidgetType> DEFAULT_WIDGETS = List.of(
            WidgetType.DASHBOARDS, WidgetType.EXTERNAL_DASHBOARDS, WidgetType.DATA_MARTS,
            WidgetType.LINEAGE, WidgetType.FAQ, WidgetType.DOCUMENTATION);

    private HomescreenLayouts() {
    }

    /** The default layout for this user: today's tiles they may see, packed two per row. */
    public static HomescreenLayout defaultLayout(HomescreenAccess access) {
        List<HomescreenWidget> widgets = new ArrayList<>();
        WidgetSize size = WidgetSize.MEDIUM;
        int index = 0;
        for (WidgetType type : DEFAULT_WIDGETS) {
            if (access.mayUse(type)) {
                int x = (index % 2) * size.cols();
                int y = (index / 2) * size.rows();
                widgets.add(new HomescreenWidget(type.name().toLowerCase(), type, x, y, size.cols(), size.rows(), false));
                index++;
            }
        }
        return new HomescreenLayout(HomescreenLayout.CURRENT_SCHEMA_VERSION, widgets);
    }

    /** Drops widgets of unknown types and widgets the user may no longer use (role removed after saving, D23). */
    public static HomescreenLayout withoutUnusable(HomescreenLayout layout, HomescreenAccess access) {
        List<HomescreenWidget> widgets = layout.widgets() == null ? List.of()
                : layout.widgets().stream().filter(access::mayUse).toList();
        return new HomescreenLayout(layout.schemaVersion(), widgets);
    }

    /**
     * For display: also puts back mandatory widgets that are missing or hidden, below everything else, and hides the
     * charts beyond {@code maxVisibleCharts} (from the top, then left), so a layout saved under a higher limit still
     * shows and saves. Hidden charts stay pinned and can be shown again by hiding another.
     */
    public static HomescreenLayout forDisplay(HomescreenLayout layout, HomescreenAccess access, int maxVisibleCharts) {
        HomescreenLayout usable = withChartLimit(withoutUnusable(layout, access), maxVisibleCharts);
        List<HomescreenWidget> widgets = new ArrayList<>();
        for (HomescreenWidget widget : usable.widgets()) {
            widgets.add(widget.type().mandatory() && widget.hidden() ? widget.withHidden(false) : widget);
        }
        Set<WidgetType> present = widgets.stream().map(HomescreenWidget::type).collect(Collectors.toSet());
        int nextY = widgets.stream().filter(w -> !w.hidden()).map(w -> w.y() + w.h()).max(Comparator.naturalOrder()).orElse(0);
        for (WidgetType type : WidgetType.values()) {
            if (type.mandatory() && access.mayUse(type) && !present.contains(type)) {
                WidgetSize size = type.defaultSize();
                widgets.add(new HomescreenWidget(type.name().toLowerCase(), type, 0, nextY, size.cols(), size.rows(), false));
                nextY += size.rows();
            }
        }
        return new HomescreenLayout(HomescreenLayout.CURRENT_SCHEMA_VERSION, widgets);
    }

    /** Hides the visible charts beyond {@code maxVisibleCharts}, keeping the first ones from the top, then left. */
    static HomescreenLayout withChartLimit(HomescreenLayout layout, int maxVisibleCharts) {
        Set<String> keep = layout.widgets().stream()
                .filter(w -> w.type() == WidgetType.CHART && !w.hidden())
                .sorted(Comparator.comparingInt(HomescreenWidget::y).thenComparingInt(HomescreenWidget::x))
                .limit(Math.max(0, maxVisibleCharts))
                .map(HomescreenWidget::id)
                .collect(Collectors.toSet());
        List<HomescreenWidget> widgets = layout.widgets().stream()
                .map(w -> w.type() == WidgetType.CHART && !w.hidden() && !keep.contains(w.id()) ? w.withHidden(true) : w)
                .toList();
        return new HomescreenLayout(layout.schemaVersion(), widgets);
    }

    /** Adds a chart widget of the default size at the first free place, scanning rows from the top. */
    public static HomescreenLayout withPinnedChart(HomescreenLayout layout, PinnedChart chart, String widgetId) {
        WidgetSize size = WidgetType.CHART.defaultSize();
        List<HomescreenWidget> visible = layout.widgets().stream().filter(w -> !w.hidden()).toList();
        for (int y = 0; ; y++) {
            for (int x = 0; x + size.cols() <= GRID_COLUMNS; x++) {
                HomescreenWidget candidate = new HomescreenWidget(widgetId, WidgetType.CHART, x, y, size.cols(), size.rows(), false, chart);
                if (visible.stream().noneMatch(other -> overlaps(candidate, other))) {
                    List<HomescreenWidget> widgets = new ArrayList<>(layout.widgets());
                    widgets.add(candidate);
                    return new HomescreenLayout(HomescreenLayout.CURRENT_SCHEMA_VERSION, widgets);
                }
            }
        }
    }

    static boolean overlaps(HomescreenWidget a, HomescreenWidget b) {
        return a.x() < b.x() + b.w() && b.x() < a.x() + a.w() && a.y() < b.y() + b.h() && b.y() < a.y() + a.h();
    }
}
