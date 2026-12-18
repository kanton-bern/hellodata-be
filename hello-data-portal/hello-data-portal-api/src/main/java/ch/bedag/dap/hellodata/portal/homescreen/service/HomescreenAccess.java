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

import ch.bedag.dap.hellodata.portal.superset.service.DashboardAccessIndex;
import ch.bedag.dap.hellodata.portal.homescreen.data.FavouriteItemType;
import ch.bedag.dap.hellodata.portal.homescreen.data.HomescreenWidget;
import ch.bedag.dap.hellodata.portal.homescreen.data.WidgetType;

import java.util.Set;

/**
 * What the current user may see, captured once per request. Every homescreen read and write goes
 * through it, so no item type can skip the permission check.
 *
 * @param dashboards          Superset dashboards the user may open
 * @param contextKeys         data domains where the user has a role other than NONE
 * @param permissions         portal permissions of the user
 * @param externalDashboards  ids of external dashboards in the user's data domains
 * @param dataMartContextKeys data domains whose data marts the user may open (admin, editor or business specialist role)
 */
public record HomescreenAccess(DashboardAccessIndex dashboards, Set<String> contextKeys, Set<String> permissions, Set<String> externalDashboards,
                               Set<String> dataMartContextKeys) {

    /** Today's home only shows tiles to users with at least one data domain role. */
    public boolean hasAnyDataDomain() {
        return !contextKeys.isEmpty();
    }

    public boolean mayUse(WidgetType type) {
        return type != null && hasAnyDataDomain() && (type.requiredPermission() == null || permissions.contains(type.requiredPermission()));
    }

    /** Like {@link #mayUse(WidgetType)}; a chart widget also needs access to the chart's dashboard. */
    public boolean mayUse(HomescreenWidget widget) {
        if (widget == null || !mayUse(widget.type())) {
            return false;
        }
        return widget.type() != WidgetType.CHART
                || widget.chart() != null && dashboards.contains(widget.chart().instanceName(), widget.chart().dashboardId());
    }

    public boolean maySee(FavouriteItemType type, String contextKey, String instanceName, String refId) {
        if (type == null || contextKey == null || refId == null || !contextKeys.contains(contextKey)) {
            return false;
        }
        return switch (type) {
            case DASHBOARD -> isNumeric(refId) && dashboards.contains(instanceName, Long.parseLong(refId));
            case EXTERNAL_DASHBOARD -> externalDashboards.contains(refId);
            case DATA_MART -> permissions.contains("DATA_MARTS") && dataMartContextKeys.contains(contextKey);
            case LINEAGE -> permissions.contains("DATA_LINEAGE");
            case DOCUMENTATION -> true;
        };
    }

    private static boolean isNumeric(String value) {
        return !value.isEmpty() && value.length() <= 18 && value.chars().allMatch(Character::isDigit);
    }
}
