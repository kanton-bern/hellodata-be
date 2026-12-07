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
package ch.bedag.dap.hellodata.portal.user_audit.repository;

import ch.bedag.dap.hellodata.portal.user_audit.entity.UserAuditLogEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.UUID;

@Repository
public interface UserAuditLogRepository extends JpaRepository<UserAuditLogEntity, UUID> {

    Page<UserAuditLogEntity> findAllByTargetUserIdOrderByOccurredAtDesc(UUID targetUserId, Pageable pageable);

    /**
     * The entries of a user that contain a text (lower case LIKE pattern, e.g. %demo%) in the actor's e-mail, the action,
     * the source, the changes (fields, values, context keys) or the name of a business / data domain they touch, or that
     * have one of the given codes as action, source or changed field (the codes whose translated label matched the search).
     * Only the changes the History shows are searched (see VISIBLE_CHANGES).
     */
    @Query(value = "SELECT l.* FROM user_audit_log l WHERE l.target_user_id = :targetUserId AND (" + SEARCH_CONDITION + ") ORDER BY l.occurred_at DESC",
            countQuery = "SELECT count(*) FROM user_audit_log l WHERE l.target_user_id = :targetUserId AND (" + SEARCH_CONDITION + ")",
            nativeQuery = true)
    Page<UserAuditLogEntity> search(@Param("targetUserId") UUID targetUserId, @Param("pattern") String pattern,
                                    @Param("codes") Collection<String> codes, Pageable pageable);

    /**
     * The changes of an entry (ch) the History shows: none of a new user (its initial values are obvious), and not the
     * dashboard groups, dashboards and RLS roles a domain lost because its new role sees every dashboard anyway
     * (the same rules as the History in the portal UI).
     */
    String VISIBLE_CHANGES = "jsonb_array_elements(l.changes) ch WHERE l.action <> 'USER_CREATED'"
            + " AND NOT (ch ->> 'field' IN ('dashboardGroups', 'dashboards', 'rlsRoles')"
            + " AND coalesce(ch -> 'after', CAST('null' AS jsonb)) IN (CAST('null' AS jsonb), CAST('[]' AS jsonb))"
            + " AND EXISTS (SELECT 1 FROM jsonb_array_elements(l.changes) r WHERE r ->> 'field' = 'role'"
            + " AND r ->> 'contextKey' = ch ->> 'contextKey'"
            + " AND r ->> 'after' IN ('HELLODATA_ADMIN', 'BUSINESS_DOMAIN_ADMIN', 'DATA_DOMAIN_ADMIN', 'DATA_DOMAIN_EDITOR')))";

    String SEARCH_CONDITION = "lower(coalesce(l.actor_email, '')) LIKE :pattern ESCAPE '\\'"
            + " OR lower(l.action) LIKE :pattern ESCAPE '\\'"
            + " OR lower(l.source) LIKE :pattern ESCAPE '\\'"
            + " OR l.action IN (:codes) OR l.source IN (:codes)"
            + " OR EXISTS (SELECT 1 FROM " + VISIBLE_CHANGES
            + " AND (lower(concat_ws(' ', ch ->> 'field', ch ->> 'contextKey', ch ->> 'before', ch ->> 'after')) LIKE :pattern ESCAPE '\\'"
            + " OR ch ->> 'field' IN (:codes)))"
            + " OR EXISTS (SELECT 1 FROM context c WHERE lower(c.name) LIKE :pattern ESCAPE '\\'"
            + " AND (c.context_key = l.context_key"
            + " OR EXISTS (SELECT 1 FROM " + VISIBLE_CHANGES + " AND ch ->> 'contextKey' = c.context_key)))";
}
