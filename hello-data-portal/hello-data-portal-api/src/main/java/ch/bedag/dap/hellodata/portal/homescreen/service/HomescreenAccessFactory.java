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

import ch.bedag.dap.hellodata.commons.security.SecurityUtils;
import ch.bedag.dap.hellodata.portal.external_dashboard.repository.ExternalDashboardRepository;
import ch.bedag.dap.hellodata.portal.superset.service.DashboardService;
import ch.bedag.dap.hellodata.portal.user.service.UserService;
import ch.bedag.dap.hellodata.commons.sidecars.context.role.HdRoleName;
import ch.bedag.dap.hellodata.portalcommon.role.entity.relation.UserContextRoleEntity;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class HomescreenAccessFactory {

    static final Set<HdRoleName> DATA_MART_ROLES = Set.of(HdRoleName.DATA_DOMAIN_ADMIN, HdRoleName.DATA_DOMAIN_EDITOR, HdRoleName.DATA_DOMAIN_BUSINESS_SPECIALIST);

    private final DashboardService dashboardService;
    private final UserService userService;
    private final ExternalDashboardRepository externalDashboardRepository;

    @Transactional(readOnly = true)
    public HomescreenAccess forCurrentUser() {
        Set<UserContextRoleEntity> dataDomainRoles = userService.getCurrentUserDataDomainRolesWithoutNone();
        Set<String> contextKeys = dataDomainRoles.stream()
                .map(UserContextRoleEntity::getContextKey)
                .collect(Collectors.toUnmodifiableSet());
        // the same roles the CloudBeaver sidecar gives the data marts of a data domain to
        Set<String> dataMartContextKeys = dataDomainRoles.stream()
                .filter(contextRole -> contextRole.getRole() != null && DATA_MART_ROLES.contains(contextRole.getRole().getName()))
                .map(UserContextRoleEntity::getContextKey)
                .collect(Collectors.toUnmodifiableSet());
        Set<String> externalDashboards = externalDashboardRepository.findAll().stream()
                .filter(external -> contextKeys.contains(external.getContextKey()))
                .map(external -> external.getId().toString())
                .collect(Collectors.toUnmodifiableSet());
        return new HomescreenAccess(dashboardService.currentUserAccessIndex(), contextKeys, Set.copyOf(SecurityUtils.getCurrentUserPermissions()), externalDashboards,
                dataMartContextKeys);
    }
}
