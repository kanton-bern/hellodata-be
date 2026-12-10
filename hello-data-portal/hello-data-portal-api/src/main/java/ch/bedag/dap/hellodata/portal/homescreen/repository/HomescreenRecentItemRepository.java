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
package ch.bedag.dap.hellodata.portal.homescreen.repository;

import ch.bedag.dap.hellodata.portal.homescreen.entity.HomescreenRecentItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Portal pages the user opened recently (data marts, lineage, documentation); dashboards come from the access log instead. */
@Repository
public interface HomescreenRecentItemRepository extends JpaRepository<HomescreenRecentItemEntity, UUID> {

    List<HomescreenRecentItemEntity> findAllByUserIdAndLastAccessedAfterOrderByLastAccessedDesc(UUID userId, OffsetDateTime since);

    /** Insert or move to the top; one statement, so two tabs opening the same page at once cannot collide. */
    @Modifying
    @Query(value = """
            INSERT INTO homescreen_recent_item (id, user_id, item_type, context_key, ref_id, title, last_accessed, created_date, created_by)
            VALUES (:id, :userId, :itemType, :contextKey, :refId, :title, :lastAccessed, LOCALTIMESTAMP, :username)
            ON CONFLICT (user_id, item_type, context_key, ref_id)
            DO UPDATE SET last_accessed = EXCLUDED.last_accessed, title = EXCLUDED.title, modified_date = EXCLUDED.created_date,
                          modified_by = EXCLUDED.created_by
            """, nativeQuery = true)
    void upsert(@Param("id") UUID id, @Param("userId") UUID userId, @Param("itemType") String itemType, @Param("contextKey") String contextKey,
                @Param("refId") String refId, @Param("title") String title, @Param("lastAccessed") OffsetDateTime lastAccessed,
                @Param("username") String username);

    /** Keeps the newest {@code keep} rows of the user. */
    @Modifying
    @Query(value = """
            DELETE FROM homescreen_recent_item
            WHERE user_id = :userId AND id NOT IN (
                SELECT id FROM homescreen_recent_item WHERE user_id = :userId ORDER BY last_accessed DESC LIMIT :keep
            )
            """, nativeQuery = true)
    void deleteAllButNewest(@Param("userId") UUID userId, @Param("keep") int keep);

    @Modifying
    @Query("DELETE FROM homescreen_recent_item r WHERE r.userId = :userId")
    void deleteAllByUserId(@Param("userId") UUID userId);
}
