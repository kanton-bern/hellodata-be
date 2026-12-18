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

import ch.bedag.dap.hellodata.portal.homescreen.data.FavouriteItemType;
import ch.bedag.dap.hellodata.portal.homescreen.data.HomescreenWidget;
import ch.bedag.dap.hellodata.portal.homescreen.data.WidgetType;
import ch.bedag.dap.hellodata.portal.superset.service.DashboardAccessIndex;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.Set;

import static ch.bedag.dap.hellodata.portal.homescreen.service.HomescreenTestData.*;
import static org.assertj.core.api.Assertions.assertThat;

class HomescreenAccessTest {

    @ParameterizedTest(name = "{0} {1}/{2}/{3} with [{4}] -> {5}")
    @CsvSource(nullValues = "null", value = {
            "DASHBOARD, dd01, bd01, 5, '', true",
            "DASHBOARD, dd01, BD01, 5, '', true",
            "DASHBOARD, dd01, bd01, 6, '', false",
            "DASHBOARD, dd01, null, 5, '', false",
            "DASHBOARD, dd01, bd01, 5x, '', false",
            "DASHBOARD, dd02, bd01, 5, '', false",
            "EXTERNAL_DASHBOARD, dd01, null, ext-1, '', true",
            "EXTERNAL_DASHBOARD, dd01, null, ext-2, '', false",
            "DATA_MART, dd01, null, dd01, DATA_MARTS, true",
            "DATA_MART, dd01, null, dd01, '', false",
            "LINEAGE, dd01, null, project, DATA_LINEAGE, true",
            "LINEAGE, dd01, null, project, '', false",
            "DOCUMENTATION, dd01, null, dd01, '', true",
            "DOCUMENTATION, dd02, null, dd02, '', false"
    })
    void maySee_followsTheRulesOfEachContentType(FavouriteItemType type, String contextKey, String instance, String refId, String permission, boolean expected) {
        HomescreenAccess access = permission.isEmpty() ? access() : access(permission);

        assertThat(access.maySee(type, contextKey, instance, refId)).isEqualTo(expected);
    }

    @Test
    void maySee_dataMart_needsADataMartRoleInTheDataDomain() {
        // a viewer of dd01 has a role there, but may not open its data marts
        HomescreenAccess viewer = new HomescreenAccess(DashboardAccessIndex.of(), Set.of(DOMAIN), Set.of("DATA_MARTS"), Set.of(), Set.of());

        assertThat(viewer.maySee(FavouriteItemType.DATA_MART, DOMAIN, null, DOMAIN)).isFalse();
        assertThat(access("DATA_MARTS").maySee(FavouriteItemType.DATA_MART, DOMAIN, null, DOMAIN)).isTrue();
    }

    @Test
    void mayUse_requiresADataDomainAndTheWidgetPermission() {
        assertThat(access().mayUse(WidgetType.FAQ)).isTrue();
        assertThat(access().mayUse(WidgetType.DATA_MARTS)).isFalse();
        assertThat(access("DATA_MARTS").mayUse(WidgetType.DATA_MARTS)).isTrue();
        assertThat(noDataDomain().mayUse(WidgetType.FAQ)).isFalse();
        assertThat(access().mayUse((WidgetType) null)).isFalse();
    }

    @Test
    void mayUse_chartWidget_needsDashboardPermissionAndAccessToTheChartsDashboard() {
        assertThat(access("DASHBOARDS").mayUse(chart("c1", 5, 10, 0, 0))).isTrue();
        assertThat(access("DASHBOARDS").mayUse(chart("c1", 6, 10, 0, 0))).as("dashboard not accessible").isFalse();
        assertThat(access().mayUse(chart("c1", 5, 10, 0, 0))).as("no DASHBOARDS permission").isFalse();
        assertThat(access("DASHBOARDS").mayUse(new HomescreenWidget("c1", WidgetType.CHART, 0, 0, 6, 4, false))).as("no chart").isFalse();
        assertThat(access("DASHBOARDS").mayUse(widget(WidgetType.FAQ, 0, 0))).isTrue();
        assertThat(access().mayUse((HomescreenWidget) null)).isFalse();
    }
}
