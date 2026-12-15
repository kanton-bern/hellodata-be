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
 * The widget catalogue (US-07). The backend owns it: the UI renders one component per type and
 * gets the list of types the current user may add from {@code GET /homescreen}.
 */
public enum WidgetType {
    DASHBOARDS(WidgetCategory.CONTENT, "DASHBOARDS", true),
    EXTERNAL_DASHBOARDS(WidgetCategory.CONTENT, "DASHBOARDS", false),
    DATA_MARTS(WidgetCategory.CONTENT, "DATA_MARTS", false),
    LINEAGE(WidgetCategory.CONTENT, "DATA_LINEAGE", false),
    FAQ(WidgetCategory.HELP, null, false),
    DOCUMENTATION(WidgetCategory.HELP, null, false),
    FAVOURITES(WidgetCategory.PERSONAL, null, false),
    /** Dashboards need DASHBOARDS, but data marts, lineage and documentation show up too, each filtered by its own permission. */
    RECENT(WidgetCategory.PERSONAL, null, false),
    /** Every user with a data domain role sees the status; only DATA_ENG gets the button to the orchestration (UI). */
    PIPELINE_STATUS(WidgetCategory.DATA_STATUS, null, false),
    /** A pinned chart (US-02). Added by pinning a chart, not from the catalogue, and may appear several times. */
    CHART(WidgetCategory.CHARTS, "DASHBOARDS", false);

    private final WidgetCategory category;
    private final String requiredPermission;
    private final boolean mandatory;

    WidgetType(WidgetCategory category, String requiredPermission, boolean mandatory) {
        this.category = category;
        this.requiredPermission = requiredPermission;
        this.mandatory = mandatory;
    }

    public WidgetCategory category() {
        return category;
    }

    /** Portal permission needed to use this widget, or null when every user with a data domain role may use it. */
    public String requiredPermission() {
        return requiredPermission;
    }

    /** Mandatory widgets cannot be hidden or removed (US-06). */
    public boolean mandatory() {
        return mandatory;
    }

    /** Whether the layout may hold more than one widget of this type. */
    public boolean repeatable() {
        return this == CHART;
    }

    public List<WidgetSize> allowedSizes() {
        return List.of(WidgetSize.values());
    }

    public WidgetSize defaultSize() {
        return WidgetSize.MEDIUM;
    }

    public enum WidgetCategory {
        CONTENT, HELP, PERSONAL, DATA_STATUS, CHARTS
    }
}
