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
package ch.bedag.dap.hellodata.portal.homescreen.data;

import java.util.List;

/**
 * Identifies a chart pinned to the homescreen (US-02). Only identifiers are stored; the chart name
 * and image are fetched as the viewing user, so permissions and row level security always apply.
 */
public record PinnedChart(String instanceName, long dashboardId, long chartId, Integer refreshMinutes) {

    /** Refresh intervals in minutes a user can choose: 15 minutes, 1 hour, 4 hours and 1 day. Null means no automatic refresh. */
    public static final List<Integer> REFRESH_MINUTES = List.of(15, 60, 240, 1440);

    /** A chart without an automatic refresh. */
    public PinnedChart(String instanceName, long dashboardId, long chartId) {
        this(instanceName, dashboardId, chartId, null);
    }

    /** Same chart, ignoring the case of the instance name. */
    public boolean sameAs(PinnedChart other) {
        return other != null && dashboardId == other.dashboardId && chartId == other.chartId
                && instanceName != null && instanceName.equalsIgnoreCase(other.instanceName);
    }
}
