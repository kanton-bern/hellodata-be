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
package ch.bedag.dap.hellodata.portal.user.controller;

import ch.bedag.dap.hellodata.commons.security.SecurityUtils;
import ch.bedag.dap.hellodata.commons.sidecars.context.HelloDataContextConfig;
import ch.bedag.dap.hellodata.portal.base.config.SystemProperties;
import ch.bedag.dap.hellodata.portal.base.util.PageUtil;
import ch.bedag.dap.hellodata.portal.dashboard_group.service.DashboardGroupService;
import ch.bedag.dap.hellodata.portal.rls_role.service.RlsRoleService;
import ch.bedag.dap.hellodata.portal.user.data.AdUserDto;
import ch.bedag.dap.hellodata.portal.user.data.AdUserOrigin;
import ch.bedag.dap.hellodata.portal.user.data.BulkAssignmentRequestDto;
import ch.bedag.dap.hellodata.portal.user.data.BulkAssignmentResultDto;
import ch.bedag.dap.hellodata.portal.user.data.ContextsDto;
import ch.bedag.dap.hellodata.portal.user.data.CreateUserRequestDto;
import ch.bedag.dap.hellodata.portal.user.data.CreateUserResponseDto;
import ch.bedag.dap.hellodata.portal.user.data.CurrentUserDto;
import ch.bedag.dap.hellodata.portal.user.data.DashboardGroupMembershipDto;
import ch.bedag.dap.hellodata.portal.user.data.DashboardsDto;
import ch.bedag.dap.hellodata.portal.user.data.DataDomainDto;
import ch.bedag.dap.hellodata.portal.user.data.UpdateContextRolesForUserDto;
import ch.bedag.dap.hellodata.portal.user.data.UserContextRoleDto;
import ch.bedag.dap.hellodata.portal.user.data.UserDto;
import ch.bedag.dap.hellodata.portal.user.data.UserWithBusinessRoleDto;
import ch.bedag.dap.hellodata.portal.user.service.BulkAssignmentService;
import ch.bedag.dap.hellodata.portal.user.service.FirstLoginProvisioningCoordinator;
import ch.bedag.dap.hellodata.portal.user.service.UserService;
import ch.bedag.dap.hellodata.portalcommon.user.entity.UserEntity;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.ClientErrorException;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.apache.commons.validator.routines.EmailValidator;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import ch.bedag.dap.hellodata.portal.user_audit.data.UserAuditSource;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Log4j2
@RestController
@RequiredArgsConstructor
@RequestMapping("/users")
public class UserController {

    private final UserService userService;
    private final DashboardGroupService dashboardGroupService;
    private final RlsRoleService rlsRoleService;
    private final BulkAssignmentService bulkAssignmentService;
    private final HelloDataContextConfig helloDataContextConfig;
    private final SystemProperties systemProperties;
    private final FirstLoginProvisioningCoordinator firstLoginProvisioningCoordinator;


    @PostMapping
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public CreateUserResponseDto createUser(@RequestBody @Valid @NotNull CreateUserRequestDto createUserRequestDto) {
        try {
            String email = createUserRequestDto.getUser().getEmail();
            if (!EmailValidator.getInstance().isValid(email)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid email");
            }
            String firstName = createUserRequestDto.getUser().getFirstName();
            String lastName = createUserRequestDto.getUser().getLastName();
            AdUserOrigin origin = createUserRequestDto.getUser().getOrigin();
            String userId = userService.createUser(email, firstName, lastName, origin, UserAuditSource.MANUAL);
            return CreateUserResponseDto.builder().userId(userId).build();
        } catch (ClientErrorException e) {
            log.error("Error on user creation", e);
            throw new ResponseStatusException(HttpStatusCode.valueOf(e.getResponse().getStatus()));
        } catch (Exception e) {
            log.error("Error on user creation", e);
            throw new ResponseStatusException(HttpStatus.EXPECTATION_FAILED, e.getMessage());
        }
    }

    @GetMapping
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public ResponseEntity<Page<UserDto>> getAllUsers(
            @RequestParam int page,
            @RequestParam int size,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String search) {

        Pageable pageable = PageUtil.createPageable(page, size, sort);
        Page<UserDto> usersPage = userService.getAllUsersPageable(pageable, search);
        return ResponseEntity.ok(usersPage);
    }

    @GetMapping("/{userId}")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public UserDto getUserById(@PathVariable String userId) {
        try {
            UserDto user = userService.getUserById(userId);
            user.setEnabledInAuthProvider(userService.isEnabledInAuthProvider(userId).orElse(null));
            return user;
        } catch (ClientErrorException e) {
            log.error("Error on getting user by id", e);
            throw new ResponseStatusException(HttpStatusCode.valueOf(e.getResponse().getStatus()));
        }
    }

    @GetMapping("/admin-emails")
    public List<String> getAdminEmails() {
        return userService.findSupportContactEmails();
    }

    @GetMapping("/current/profile")
    public CurrentUserDto getPermissionsForCurrentUser() {
        try {
            UUID currentUserId = SecurityUtils.getCurrentUserId();
            // Permissions from the auth token by default (empty for a not-yet-provisioned user).
            Set<String> permissions = getCurrentUserPermissions();

            if (currentUserId == null) {
                // First access of a brand-new user. Provisioning was moved out of the per-request
                // auth converter, so trigger it here - once, idempotent, single-flight. This is the
                // first call the portal makes after login, so it runs before the rest of the app's
                // requests. The SecurityContext for THIS request was built before provisioning, so
                // read the fresh id and authorities from the newly created record.
                UUID keycloakId = SecurityUtils.getCurrentUserKeycloakId();
                UserEntity provisioned = firstLoginProvisioningCoordinator.provisionOnFirstAccess(
                        SecurityUtils.getCurrentUserEmail(),
                        SecurityUtils.getCurrentUserFirstName(),
                        SecurityUtils.getCurrentUserLastName(),
                        keycloakId != null ? keycloakId.toString() : null
                );
                if (provisioned != null) {
                    currentUserId = provisioned.getId();
                    permissions = userService.getUserPortalPermissions(currentUserId);
                }
            }

            if (currentUserId != null) {
                log.debug("Current user id {}", currentUserId);
                String currentUserIdStr = currentUserId.toString();
                boolean firstLogin = userService.isFirstLogin(currentUserIdStr);
                userService.updateLastAccess(currentUserIdStr);
                // Fetch isSuperuser from database to avoid using cached token value
                boolean isSuperuser = userService.isUserSuperuser(currentUserId);
                return new CurrentUserDto(SecurityUtils.getCurrentUserEmail(), permissions, isSuperuser,
                        helloDataContextConfig.getBusinessContext().getName(), systemProperties.isDisableLogout(),
                        userService.isUserDisabled(currentUserIdStr), userService.getSelectedLanguage(currentUserIdStr),
                        firstLogin, false
                );
            }
            // Authenticated but still no portal account. Only flag provisioning (onboarding overlay)
            // when auto-provisioning is enabled - otherwise the user was not invited and will never be
            // provisioned, so they must see the regular "permission missing" page with the admin list.
            boolean provisioning = systemProperties.isAutoProvisionViewerOnLogin();
            return new CurrentUserDto(SecurityUtils.getCurrentUserEmail(), permissions, false,
                    helloDataContextConfig.getBusinessContext().getName(), systemProperties.isDisableLogout(),
                    false, Locale.ROOT, provisioning, provisioning);
        } catch (ClientErrorException e) {
            log.error("Error on getting user sessions", e);
            throw new ResponseStatusException(HttpStatusCode.valueOf(e.getResponse().getStatus()));
        }
    }

    @GetMapping("/current/context-roles")
    public List<UserContextRoleDto> getContextRolesForCurrentUser() {
        try {
            UUID currentUserId = SecurityUtils.getCurrentUserId();
            // A disabled user keeps the role assignments in the database (restored on enable), but must not see them
            if (currentUserId != null && !userService.isUserDisabled(currentUserId.toString())) {
                return userService.getContextRolesForUser(currentUserId);
            }
            return new ArrayList<>();
        } catch (ClientErrorException e) {
            log.error("Error on getting user sessions", e);
            throw new ResponseStatusException(HttpStatusCode.valueOf(e.getResponse().getStatus()));
        }
    }

    @DeleteMapping("/{userId}")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public void deleteUserById(@PathVariable String userId) {
        try {
            userService.deleteUserById(userId);
        } catch (ClientErrorException e) {
            log.error("Error on user deletion", e);
            throw new ResponseStatusException(HttpStatusCode.valueOf(e.getResponse().getStatus()));
        }
    }

    @PatchMapping("/{userId}/disable")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public UserDto disableUserById(@PathVariable String userId) {
        try {
            return userService.disableUserById(userId);
        } catch (ClientErrorException e) {
            log.error("Error on user disable", e);
            throw new ResponseStatusException(HttpStatusCode.valueOf(e.getResponse().getStatus()));
        }
    }

    @PatchMapping("/{userId}/enable")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public UserDto enableUserById(@PathVariable String userId) {
        try {
            return userService.enableUserById(userId);
        } catch (ClientErrorException e) {
            log.error("Error on user enable", e);
            throw new ResponseStatusException(HttpStatusCode.valueOf(e.getResponse().getStatus()));
        }
    }

    @GetMapping("/{userId}/dashboards")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public DashboardsDto getDashboardsMarkUser(@PathVariable String userId) {
        return userService.getDashboardsMarkUser(userId);
    }

    @GetMapping("/contexts")
    @PreAuthorize("hasAnyAuthority('DASHBOARDS')")
    public ContextsDto getAvailableContexts() {
        return userService.getAvailableContexts();
    }

    @GetMapping("/{userId}/context-roles")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public List<UserContextRoleDto> getContextRolesForUser(@PathVariable UUID userId) {
        return userService.getContextRolesForUser(userId);
    }

    @PatchMapping("/{userId}/context-roles")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public void updateContextRolesForUser(@PathVariable UUID userId, @NotNull @Valid @RequestBody UpdateContextRolesForUserDto updateContextRolesForUserDto) {
        userService.updateContextRolesForUser(userId, updateContextRolesForUserDto, true, UserAuditSource.MANUAL);
    }

    @GetMapping("/context-roles")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public ResponseEntity<Page<UserWithBusinessRoleDto>> getAllUsersWithContextRoles(
            @RequestParam int page,
            @RequestParam int size,
            @RequestParam(required = false) String search) {
        Pageable pageable = PageUtil.createPageable(page, size, null, "email", org.springframework.data.domain.Sort.Direction.ASC);
        Page<UserWithBusinessRoleDto> result = userService.getAllUsersWithBusinessDomainRolePaginated(pageable, search);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/bulk-assignments")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public ResponseEntity<BulkAssignmentResultDto> executeBulkAssignment(@NotNull @Valid @RequestBody BulkAssignmentRequestDto request) {
        BulkAssignmentResultDto result = bulkAssignmentService.executeBulkAssignment(request);
        return ResponseEntity.ok(result);
    }

    @GetMapping("/{userId}/dashboard-groups-membership")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public List<DashboardGroupMembershipDto> getDashboardGroupMembership(
            @PathVariable UUID userId, @RequestParam String contextKey) {
        return dashboardGroupService.getDashboardGroupMembership(userId, contextKey);
    }

    @GetMapping("/{userId}/rls-roles")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public List<String> getSelectedRlsRoles(@PathVariable UUID userId, @RequestParam String contextKey) {
        return rlsRoleService.getSelectedRlsRoleKeys(userId, contextKey);
    }

    @GetMapping("search/{email}")
    @PreAuthorize("hasAnyAuthority('USER_MANAGEMENT')")
    public List<AdUserDto> searchUser(@PathVariable String email) {
        return userService.searchUserOmitCreated(email);
    }

    /**
     * Returns all available data domains for current user
     *
     * @return list of data domains
     */
    @GetMapping("/data-domains")
    public List<DataDomainDto> getAvailableDataDomains() {
        return userService.getAvailableDataDomains();
    }

    @PatchMapping("/{userId}/set-selected-lang/{lang}")
    public void setSelectedLanguageForUser(@PathVariable String userId, @PathVariable Locale lang) {
        userService.setSelectedLanguage(userId, lang);
    }

    private Set<String> getCurrentUserPermissions() {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        if (currentUserId != null) {
            return userService.getUserPortalPermissions(currentUserId);
        }
        return new HashSet<>();
    }
}
