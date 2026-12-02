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

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DashboardAccessIndexTest {

    private final DashboardAccessIndex index = DashboardAccessIndex.of(
            new DashboardAccessIndex.Entry("BD01", "dd01", 5),
            new DashboardAccessIndex.Entry("bd02", null, 7));

    @Test
    void contains_matchesInstanceAndId_ignoringCase() {
        assertThat(index.contains("bd01", 5)).isTrue();
        assertThat(index.contains("bd01", 7)).isFalse();
        assertThat(index.contains(null, 5)).isFalse();
        assertThat(index.size()).isEqualTo(2);
    }

    @Test
    void containsInContext_matchesDataDomainAndId_andSkipsEntriesWithoutContext() {
        assertThat(index.containsInContext("DD01", 5)).isTrue();
        assertThat(index.containsInContext("dd02", 5)).isFalse();
        assertThat(index.containsInContext("dd01", 7)).isFalse();
        assertThat(index.containsInContext(null, 5)).isFalse();
    }
}
