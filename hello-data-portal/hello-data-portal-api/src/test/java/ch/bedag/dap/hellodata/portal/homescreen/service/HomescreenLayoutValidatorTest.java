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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.chart;
import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.hiddenChart;
import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.layout;
import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.widget;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class HomescreenLayoutValidatorTest {

    private static final Set<WidgetType> DASHBOARDS_REQUIRED = Set.of(WidgetType.DASHBOARDS);
    private static final int MAX_VISIBLE = HomescreenLayoutValidator.DEFAULT_MAX_VISIBLE_CHARTS;

    static Stream<Arguments> invalidLayouts() {
        List<HomescreenWidget> tooMany = new ArrayList<>();
        for (int i = 0; i < HomescreenLayoutValidator.MAX_WIDGETS + 1; i++) {
            tooMany.add(new HomescreenWidget("w" + i, WidgetType.DASHBOARDS, 0, i * 4, 6, 4, false));
        }
        HomescreenWidget dashboards = widget(WidgetType.DASHBOARDS, 0, 0);
        List<HomescreenWidget> tooManyCharts = new ArrayList<>(List.of(dashboards));
        for (int i = 0; i <= HomescreenLayoutValidator.MAX_PINNED_CHARTS; i++) {
            tooManyCharts.add(hiddenChart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        List<HomescreenWidget> tooManyVisibleCharts = new ArrayList<>(List.of(dashboards));
        for (int i = 0; i <= MAX_VISIBLE; i++) {
            tooManyVisibleCharts.add(chart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        return Stream.of(
                Arguments.of("too many charts", new HomescreenLayout(1, tooManyCharts), "At most 8 charts"),
                Arguments.of("too many visible charts", new HomescreenLayout(1, tooManyVisibleCharts), "At most 4 charts can be shown"),
                Arguments.of("same chart twice", layout(dashboards, chart("c1", 5, 10, 6, 0), chart("c2", 5, 10, 0, 4)), "pinned twice"),
                Arguments.of("chart widget without chart", layout(dashboards, new HomescreenWidget("c1", WidgetType.CHART, 6, 0, 6, 4, false)), "no valid chart"),
                Arguments.of("chart without ids", layout(dashboards, new HomescreenWidget("c1", WidgetType.CHART, 6, 0, 6, 4, false,
                        new PinnedChart(" ", 0, 10))), "no valid chart"),
                Arguments.of("chart on another widget", layout(dashboards, new HomescreenWidget("faq", WidgetType.FAQ, 6, 0, 6, 4, false,
                        new PinnedChart("bd01", 5, 10))), "Only chart widgets"),
                Arguments.of("no widget list", new HomescreenLayout(1, null), "no widget list"),
                Arguments.of("too many widgets", new HomescreenLayout(1, tooMany), "more than"),
                Arguments.of("unknown type", layout(dashboards, new HomescreenWidget("x", null, 6, 0, 6, 4, false)), "type is missing"),
                Arguments.of("bad id", layout(dashboards, new HomescreenWidget("a b<script>", WidgetType.FAQ, 6, 0, 6, 4, false)), "id is invalid"),
                Arguments.of("duplicate id", layout(dashboards, new HomescreenWidget("dashboards", WidgetType.FAQ, 6, 0, 6, 4, false)), "used twice"),
                Arguments.of("duplicate type", layout(dashboards, new HomescreenWidget("other", WidgetType.DASHBOARDS, 6, 0, 6, 4, false)), "used twice"),
                Arguments.of("free size", layout(dashboards, new HomescreenWidget("faq", WidgetType.FAQ, 6, 0, 5, 4, false)), "size is not allowed"),
                Arguments.of("beyond right edge", layout(dashboards, new HomescreenWidget("faq", WidgetType.FAQ, 8, 0, 6, 4, false)), "outside the grid"),
                Arguments.of("negative row", layout(dashboards, new HomescreenWidget("faq", WidgetType.FAQ, 6, -1, 6, 4, false)), "outside the grid"),
                Arguments.of("too far down", layout(dashboards, new HomescreenWidget("faq", WidgetType.FAQ, 6, 501, 6, 4, false)), "outside the grid"),
                Arguments.of("mandatory hidden", layout(new HomescreenWidget("dashboards", WidgetType.DASHBOARDS, 0, 0, 6, 4, true)), "cannot be hidden"),
                Arguments.of("mandatory removed", layout(widget(WidgetType.FAQ, 0, 0)), "cannot be removed"),
                Arguments.of("overlap", layout(dashboards, new HomescreenWidget("faq", WidgetType.FAQ, 4, 2, 4, 3, false)), "overlap"));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidLayouts")
    void validate_rejectsInvalidLayouts(String name, HomescreenLayout layout, String message) {
        assertThatThrownBy(() -> HomescreenLayoutValidator.validate(layout, DASHBOARDS_REQUIRED, MAX_VISIBLE))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining(message);
    }

    @Test
    void validate_acceptsAValidLayout_includingHiddenWidgetsThatWouldOverlap() {
        HomescreenLayout valid = layout(
                widget(WidgetType.DASHBOARDS, 0, 0),
                new HomescreenWidget("faq", WidgetType.FAQ, 6, 0, 6, 6, false),
                new HomescreenWidget("lineage", WidgetType.LINEAGE, 0, 0, 12, 4, true),
                new HomescreenWidget("recent", WidgetType.RECENT, 0, 6, 4, 3, false));

        assertThatCode(() -> HomescreenLayoutValidator.validate(valid, DASHBOARDS_REQUIRED, MAX_VISIBLE)).doesNotThrowAnyException();
    }

    @Test
    void validate_acceptsPinnedChartsUpToTheCap_withOnlyTheVisibleLimitShown() {
        List<HomescreenWidget> widgets = new ArrayList<>(List.of(widget(WidgetType.DASHBOARDS, 0, 0)));
        for (int i = 0; i < HomescreenLayoutValidator.MAX_PINNED_CHARTS; i++) {
            widgets.add(i < MAX_VISIBLE ? chart("c" + i, 5, 100 + i, 0, 4 + i * 4) : hiddenChart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }

        assertThatCode(() -> HomescreenLayoutValidator.validate(new HomescreenLayout(1, widgets), DASHBOARDS_REQUIRED, MAX_VISIBLE)).doesNotThrowAnyException();
    }

    @Test
    void validate_visibleChartLimit_followsTheGivenValue() {
        List<HomescreenWidget> widgets = new ArrayList<>(List.of(widget(WidgetType.DASHBOARDS, 0, 0)));
        for (int i = 0; i < 6; i++) {
            widgets.add(chart("c" + i, 5, 100 + i, 0, 4 + i * 4));
        }
        HomescreenLayout sixVisible = new HomescreenLayout(1, widgets);

        assertThatCode(() -> HomescreenLayoutValidator.validate(sixVisible, DASHBOARDS_REQUIRED, 6)).doesNotThrowAnyException();
        assertThatThrownBy(() -> HomescreenLayoutValidator.validate(sixVisible, DASHBOARDS_REQUIRED, 5))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("At most 5 charts can be shown");
    }

    @Test
    void validate_userWithoutAccessToMandatoryWidget_mayHaveItMissing() {
        assertThatCode(() -> HomescreenLayoutValidator.validate(layout(widget(WidgetType.FAQ, 0, 0)), Set.of(), MAX_VISIBLE)).doesNotThrowAnyException();
    }
}
