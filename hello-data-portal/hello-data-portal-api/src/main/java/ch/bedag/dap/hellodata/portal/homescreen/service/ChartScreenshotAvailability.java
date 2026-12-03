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

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Remembers Superset instances that refused to render screenshots (THUMBNAILS off), so pinned chart
 * tiles fail fast for a while instead of sending a render request on every home visit (D16).
 */
@Component
public class ChartScreenshotAvailability {

    static final Duration REMEMBER_FOR = Duration.ofMinutes(15);

    private final Map<String, Instant> unavailableUntil = new ConcurrentHashMap<>();
    private final Clock clock;

    public ChartScreenshotAvailability(Optional<Clock> clock) {
        this.clock = clock.orElse(Clock.systemUTC());
    }

    public void markUnavailable(String instanceName) {
        unavailableUntil.put(key(instanceName), Instant.now(clock).plus(REMEMBER_FOR));
    }

    public boolean isUnavailable(String instanceName) {
        Instant until = unavailableUntil.get(key(instanceName));
        if (until == null) {
            return false;
        }
        if (Instant.now(clock).isAfter(until)) {
            unavailableUntil.remove(key(instanceName), until);
            return false;
        }
        return true;
    }

    private static String key(String instanceName) {
        return instanceName.toLowerCase(Locale.ROOT);
    }
}
