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

import java.time.OffsetDateTime;

/**
 * Something the user opened recently. {@link FavouriteItemType#DASHBOARD} entries come from the Superset
 * dashboard_access log (synced by the sidecar, up to an hour late) and carry the dashboard fields; data marts,
 * lineage projects and documentation are recorded by the portal when the user opens them, with {@code refId}
 * like the favourite of the same type.
 */
public record RecentItemDto(FavouriteItemType type, String contextKey, String refId, Long dashboardId, String title, String dashboardTitle,
                            String dashboardSlug, OffsetDateTime lastAccessed) {

    public static RecentItemDto dashboard(String contextKey, long dashboardId, String dashboardTitle, String dashboardSlug, OffsetDateTime lastAccessed) {
        return new RecentItemDto(FavouriteItemType.DASHBOARD, contextKey, String.valueOf(dashboardId), dashboardId, dashboardTitle, dashboardTitle, dashboardSlug,
                lastAccessed);
    }

    public static RecentItemDto portalItem(FavouriteItemType type, String contextKey, String refId, String title, OffsetDateTime lastAccessed) {
        return new RecentItemDto(type, contextKey, refId, null, title, null, null, lastAccessed);
    }
}
