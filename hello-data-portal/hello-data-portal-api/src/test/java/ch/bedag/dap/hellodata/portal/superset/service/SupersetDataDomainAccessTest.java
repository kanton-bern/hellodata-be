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

import ch.bedag.dap.hellodata.commons.metainfomodel.repository.HdContextRepository;
import ch.bedag.dap.hellodata.commons.metainfomodel.service.MetaInfoResourceService;
import ch.bedag.dap.hellodata.commons.security.HellodataAuthenticationToken;
import ch.bedag.dap.hellodata.portal.user.service.UserService;
import ch.bedag.dap.hellodata.portalcommon.dashboard_access.repository.DashboardAccessRepository;
import ch.bedag.dap.hellodata.portalcommon.query.repository.QueryRepository;
import ch.bedag.dap.hellodata.portalcommon.role.entity.relation.UserContextRoleEntity;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collections;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * The Superset endpoints take the data domain (contextKey) from the client, so every one of them
 * must check that the caller has a role in that data domain (GHSA-2pj4-gcv9-5m6x).
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SupersetDataDomainAccessTest {

    private static final String OTHER_DOMAIN = "Default_Data_Domain";
    private static final String OWN_DOMAIN = "Extra_Data_Domain";

    @Mock
    private UserService userService;
    @Mock
    private QueryRepository queryRepository;
    @Mock
    private DashboardAccessRepository dashboardAccessRepository;
    @Mock
    private HdContextRepository hdContextRepository;
    @Mock
    private MetaInfoResourceService metaInfoResourceService;

    @InjectMocks
    private QueryService queryService;
    @InjectMocks
    private DashboardAccessService dashboardAccessService;
    @InjectMocks
    private DashboardService dashboardService;

    private final Pageable pageable = PageRequest.of(0, 10);

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private void loginAs(boolean superuser) {
        SecurityContextHolder.getContext().setAuthentication(
                new HellodataAuthenticationToken(UUID.randomUUID(), "first", "last", "user@example.org", superuser, Collections.emptySet()));
    }

    private void denyAccessTo(String contextKey) {
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN, "denied"))
                .when(userService).validateUserHasAccessToContext(eq(contextKey), anyString());
    }

    @Test
    void queries_of_a_foreign_data_domain_are_forbidden() {
        loginAs(false);
        denyAccessTo(OTHER_DOMAIN);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> queryService.findQueries(OTHER_DOMAIN, pageable, null));

        assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        verifyNoInteractions(queryRepository);
    }

    @Test
    void queries_of_an_own_data_domain_are_returned() {
        loginAs(false);
        given(queryRepository.findAllByContextKey(pageable, OWN_DOMAIN)).willReturn(Page.empty(pageable));

        assertThat(queryService.findQueries(OWN_DOMAIN, pageable, null)).isEmpty();

        verify(userService).validateUserHasAccessToContext(eq(OWN_DOMAIN), anyString());
    }

    @Test
    void dashboard_access_of_a_foreign_data_domain_is_forbidden() {
        loginAs(false);
        denyAccessTo(OTHER_DOMAIN);

        assertThrows(ResponseStatusException.class, () -> dashboardAccessService.findDashboardAccess(OTHER_DOMAIN, pageable, null));

        verifyNoInteractions(dashboardAccessRepository);
    }

    @Test
    void dashboard_access_without_data_domain_is_limited_to_own_domains_for_non_superuser() {
        loginAs(false);
        UserContextRoleEntity role = new UserContextRoleEntity();
        role.setContextKey(OWN_DOMAIN);
        given(userService.getCurrentUserDataDomainRolesWithoutNone()).willReturn(Set.of(role));
        given(dashboardAccessRepository.findAllByContextKeyIn(pageable, Set.of(OWN_DOMAIN))).willReturn(Page.empty(pageable));

        dashboardAccessService.findDashboardAccess(null, pageable, null);

        verify(dashboardAccessRepository).findAllByContextKeyIn(pageable, Set.of(OWN_DOMAIN));
        verify(dashboardAccessRepository, never()).findAll(any(Pageable.class));
    }

    @Test
    void dashboard_access_without_data_domain_is_empty_for_user_without_domains() {
        loginAs(false);
        given(userService.getCurrentUserDataDomainRolesWithoutNone()).willReturn(Set.of());

        assertThat(dashboardAccessService.findDashboardAccess(null, pageable, null)).isEmpty();

        verifyNoInteractions(dashboardAccessRepository);
    }

    @Test
    void dashboard_access_without_data_domain_returns_all_for_superuser() {
        loginAs(true);
        given(dashboardAccessRepository.findAll(pageable)).willReturn(Page.empty(pageable));

        dashboardAccessService.findDashboardAccess(null, pageable, null);

        verify(dashboardAccessRepository).findAll(pageable);
    }

    @Test
    void dashboard_import_into_a_foreign_data_domain_is_forbidden() {
        loginAs(false);
        denyAccessTo(OTHER_DOMAIN);
        MockMultipartFile file = new MockMultipartFile("file", "dashboards.zip", "application/zip", new byte[]{1, 2, 3});

        assertThrows(ResponseStatusException.class, () -> dashboardService.uploadDashboardsFile(file, OTHER_DOMAIN, true));

        verifyNoInteractions(metaInfoResourceService);
    }
}
