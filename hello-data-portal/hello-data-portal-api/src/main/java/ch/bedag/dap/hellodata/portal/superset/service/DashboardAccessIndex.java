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
package ch.bedag.dap.hellodata.portal.superset.service;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Immutable snapshot of the Superset dashboards the current user may open, keyed by
 * (instance name, dashboard id). Build it once per request with
 * {@link DashboardService#currentUserAccessIndex()} and run every access check of that request
 * against it, instead of re-scanning all dashboard metadata per check.
 */
public final class DashboardAccessIndex {

    private final Set<String> keys;
    private final Set<String> contextKeys;

    private DashboardAccessIndex(Set<String> keys, Set<String> contextKeys) {
        this.keys = Set.copyOf(keys);
        this.contextKeys = Set.copyOf(contextKeys);
    }

    public boolean contains(String instanceName, long dashboardId) {
        return instanceName != null && keys.contains(key(instanceName, dashboardId));
    }

    /** Same check by data domain, for sources that know the context key but not the Superset instance (e.g. dashboard_access). */
    public boolean containsInContext(String contextKey, long dashboardId) {
        return contextKey != null && contextKeys.contains(key(contextKey, dashboardId));
    }

    public int size() {
        return keys.size();
    }

    /** One accessible dashboard. */
    public record Entry(String instanceName, String contextKey, long dashboardId) {
    }

    /** An index with exactly the given entries (used by callers' tests). */
    public static DashboardAccessIndex of(Entry... entries) {
        Builder builder = builder();
        for (Entry entry : entries) {
            builder.add(entry.instanceName(), entry.contextKey(), entry.dashboardId());
        }
        return builder.build();
    }

    static Builder builder() {
        return new Builder();
    }

    private static String key(String instanceName, long dashboardId) {
        return instanceName.toLowerCase(Locale.ROOT) + "/" + dashboardId;
    }

    static final class Builder {
        private final Set<String> keys = new HashSet<>();
        private final Set<String> contextKeys = new HashSet<>();

        Builder add(String instanceName, String contextKey, long dashboardId) {
            keys.add(key(instanceName, dashboardId));
            if (contextKey != null) {
                contextKeys.add(key(contextKey, dashboardId));
            }
            return this;
        }

        DashboardAccessIndex build() {
            return new DashboardAccessIndex(keys, contextKeys);
        }
    }
}
