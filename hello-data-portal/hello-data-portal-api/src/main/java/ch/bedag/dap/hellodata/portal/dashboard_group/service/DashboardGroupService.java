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
package ch.bedag.dap.hellodata.portal.dashboard_group.service;

import ch.bedag.dap.hellodata.portal.dashboard_group.data.DashboardGroupCreateDto;
import ch.bedag.dap.hellodata.portal.dashboard_group.data.DashboardGroupDomainUserDto;
import ch.bedag.dap.hellodata.portal.dashboard_group.data.DashboardGroupDto;
import ch.bedag.dap.hellodata.portal.dashboard_group.data.DashboardGroupUpdateDto;
import ch.bedag.dap.hellodata.portal.dashboard_group.entity.DashboardGroupEntity;
import ch.bedag.dap.hellodata.portal.dashboard_group.entity.DashboardGroupEntry;
import ch.bedag.dap.hellodata.portal.dashboard_group.entity.DashboardGroupUserEntry;
import ch.bedag.dap.hellodata.portal.dashboard_group.repository.DashboardGroupRepository;
import ch.bedag.dap.hellodata.portal.rls_role.service.RlsRoleService;
import ch.bedag.dap.hellodata.portal.user.data.DashboardGroupMembershipDto;
import ch.bedag.dap.hellodata.portal.user.event.UserDashboardSyncEvent;
import ch.bedag.dap.hellodata.portal.user_audit.data.UserAuditAction;
import ch.bedag.dap.hellodata.portal.user_audit.data.UserAuditChange;
import ch.bedag.dap.hellodata.portal.user_audit.data.UserAuditSource;
import ch.bedag.dap.hellodata.portal.user_audit.service.UserAuditService;
import ch.bedag.dap.hellodata.portalcommon.role.entity.relation.UserContextRoleEntity;
import ch.bedag.dap.hellodata.portalcommon.role.repository.UserContextRoleRepository;
import ch.bedag.dap.hellodata.portalcommon.user.entity.UserEntity;
import ch.bedag.dap.hellodata.portalcommon.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.modelmapper.ModelMapper;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;
import java.util.stream.Collectors;

@Log4j2
@Service
@RequiredArgsConstructor
public class DashboardGroupService {
    private static final List<String> ELIGIBLE_ROLE_NAMES = List.of("DATA_DOMAIN_VIEWER", "DATA_DOMAIN_BUSINESS_SPECIALIST");

    private final DashboardGroupRepository dashboardGroupRepository;
    private final UserContextRoleRepository userContextRoleRepository;
    private final UserRepository userRepository;
    private final ModelMapper modelMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final UserAuditService userAuditService;

    @Transactional(readOnly = true)
    public Page<DashboardGroupDto> getAllDashboardGroups(String contextKey, Pageable pageable, String search) {
        Page<DashboardGroupEntity> page;
        if (search != null && !search.isBlank()) {
            page = dashboardGroupRepository.searchByContextKeyAndNameOrDashboardTitle(contextKey, search, pageable);
        } else {
            page = dashboardGroupRepository.findAllByContextKey(contextKey, pageable);
        }
        return page.map(entity -> modelMapper.map(entity, DashboardGroupDto.class));
    }

    @Transactional(readOnly = true)
    public DashboardGroupDto getDashboardGroupById(UUID id) {
        Optional<DashboardGroupEntity> entity = dashboardGroupRepository.findById(id);
        if (entity.isEmpty()) {
            log.error("Dashboard group with id {} not found", id);
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return modelMapper.map(entity.get(), DashboardGroupDto.class);
    }

    @Transactional
    public UUID create(DashboardGroupCreateDto createDto) {
        if (dashboardGroupRepository.existsByNameIgnoreCaseAndContextKey(createDto.getName(), createDto.getContextKey())) {
            log.error("Dashboard group with name '{}' already exists in context '{}'", createDto.getName(), createDto.getContextKey());
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Dashboard group with this name already exists");
        }
        DashboardGroupEntity entity = modelMapper.map(createDto, DashboardGroupEntity.class);
        entity.setRlsRoles(sanitizeRlsRoles(createDto.getRlsRoles()));
        dashboardGroupRepository.save(entity);
        auditMembershipChanges(entity.getContextKey(), null, null, entity.getName(), entity.getUsers());

        // If the new group has users and dashboards or RLS roles, sync those users after commit
        boolean hasUsers = entity.getUsers() != null && !entity.getUsers().isEmpty();
        boolean hasDashboards = entity.getEntries() != null && !entity.getEntries().isEmpty();
        boolean hasRlsRoles = entity.getRlsRoles() != null && !entity.getRlsRoles().isEmpty();
        if (hasUsers && (hasDashboards || hasRlsRoles)) {
            String contextKey = createDto.getContextKey();
            Set<String> userIds = entity.getUsers().stream()
                    .map(DashboardGroupUserEntry::getId)
                    .collect(Collectors.toSet());
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    for (String userId : userIds) {
                        eventPublisher.publishEvent(new UserDashboardSyncEvent(UUID.fromString(userId), contextKey));
                    }
                }
            });
        }
        return entity.getId();
    }

    @Transactional
    public void update(DashboardGroupUpdateDto updateDto) {
        Optional<DashboardGroupEntity> entity = dashboardGroupRepository.findById(updateDto.getId());
        if (entity.isEmpty()) {
            log.error("Dashboard group with id {} not found", updateDto.getId());
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        if (dashboardGroupRepository.existsByNameIgnoreCaseAndContextKeyAndIdNot(updateDto.getName(), updateDto.getContextKey(), updateDto.getId())) {
            log.error("Dashboard group with name '{}' already exists in context '{}'", updateDto.getName(), updateDto.getContextKey());
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Dashboard group with this name already exists");
        }
        DashboardGroupEntity entityToUpdate = entity.get();

        // Find users whose membership changed
        Set<String> oldUserIds = entityToUpdate.getUsers() != null
                ? entityToUpdate.getUsers().stream().map(DashboardGroupUserEntry::getId).collect(Collectors.toSet())
                : Collections.emptySet();
        Set<String> newUserIds = updateDto.getUsers() != null
                ? updateDto.getUsers().stream().map(DashboardGroupUserEntry::getId).collect(Collectors.toSet())
                : Collections.emptySet();

        // Users added or removed from group need sync
        Set<String> usersToSync = new HashSet<>();
        usersToSync.addAll(oldUserIds);
        usersToSync.addAll(newUserIds);
        // Remove users that didn't change (were in both old and new)
        Set<String> unchangedUsers = new HashSet<>(oldUserIds);
        unchangedUsers.retainAll(newUserIds);
        usersToSync.removeAll(unchangedUsers);

        // Also check if dashboards changed - if so, sync all users (both old and new)
        boolean dashboardsChanged = haveDashboardsChanged(entityToUpdate.getEntries(), updateDto.getEntries());
        boolean rlsRolesChanged = haveRlsRolesChanged(entityToUpdate.getRlsRoles(), updateDto.getRlsRoles());
        if (dashboardsChanged || rlsRolesChanged) {
            // When dashboards or RLS roles change, we need to sync all users who are or were in the group
            usersToSync.addAll(oldUserIds);
            usersToSync.addAll(newUserIds);
        }

        auditMembershipChanges(updateDto.getContextKey(), entityToUpdate.getName(), entityToUpdate.getUsers(), updateDto.getName(), updateDto.getUsers());

        // Update entity fields explicitly (not using modelMapper to avoid list merging issues)
        entityToUpdate.setName(updateDto.getName());
        entityToUpdate.setContextKey(updateDto.getContextKey());
        entityToUpdate.setEntries(updateDto.getEntries());
        entityToUpdate.setUsers(updateDto.getUsers());
        entityToUpdate.setRlsRoles(sanitizeRlsRoles(updateDto.getRlsRoles()));
        dashboardGroupRepository.save(entityToUpdate);

        // Sync affected users to Superset after transaction commits,
        // so async event handlers see committed data
        if (!usersToSync.isEmpty()) {
            String contextKey = updateDto.getContextKey();
            Set<String> usersToSyncCopy = Set.copyOf(usersToSync);
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    for (String userId : usersToSyncCopy) {
                        eventPublisher.publishEvent(new UserDashboardSyncEvent(UUID.fromString(userId), contextKey));
                    }
                }
            });
        }
    }

    /**
     * Records one audit entry per user that was added to or removed from the group by editing the group itself.
     * Memberships changed from the user side are covered by the snapshot diff of the user audit.
     */
    private void auditMembershipChanges(String contextKey, String nameBefore, List<DashboardGroupUserEntry> usersBefore,
                                        String nameAfter, List<DashboardGroupUserEntry> usersAfter) {
        Map<String, DashboardGroupUserEntry> before = toUsersById(usersBefore);
        Map<String, DashboardGroupUserEntry> after = toUsersById(usersAfter);
        Set<String> affected = new LinkedHashSet<>(before.keySet());
        affected.addAll(after.keySet());
        for (String userId : affected) {
            boolean wasMember = before.containsKey(userId);
            boolean isMember = after.containsKey(userId);
            if (wasMember != isMember) {
                auditMembershipChange(userId, contextKey, wasMember ? nameBefore : null, isMember ? nameAfter : null);
            }
        }
    }

    private void auditMembershipChange(String userId, String contextKey, String nameBefore, String nameAfter) {
        // the target email comes from the user table, never from the request body (which the client controls)
        Optional<UserEntity> user = findPortalUser(userId);
        if (user.isEmpty()) {
            log.warn("Skipping audit of dashboard group membership, no portal user with id {}", userId);
            return;
        }
        UserAuditChange change = new UserAuditChange(UserAuditChange.FIELD_DASHBOARD_GROUPS, contextKey, nameBefore, nameAfter);
        userAuditService.recordChanges(user.get().getId(), user.get().getEmail(), UserAuditAction.DASHBOARD_GROUP_MEMBERSHIP_CHANGED, UserAuditSource.MANUAL, List.of(change));
    }

    private Optional<UserEntity> findPortalUser(String userId) {
        try {
            return userRepository.findById(UUID.fromString(userId));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static Map<String, DashboardGroupUserEntry> toUsersById(List<DashboardGroupUserEntry> users) {
        Map<String, DashboardGroupUserEntry> byId = new LinkedHashMap<>();
        if (users != null) {
            users.forEach(user -> byId.putIfAbsent(user.getId(), user));
        }
        return byId;
    }

    private boolean haveDashboardsChanged(List<DashboardGroupEntry> oldEntries, List<DashboardGroupEntry> newEntries) {
        Set<Integer> oldIds = oldEntries != null
                ? oldEntries.stream().map(DashboardGroupEntry::getDashboardId).collect(Collectors.toSet())
                : Collections.emptySet();
        Set<Integer> newIds = newEntries != null
                ? newEntries.stream().map(DashboardGroupEntry::getDashboardId).collect(Collectors.toSet())
                : Collections.emptySet();
        return !oldIds.equals(newIds);
    }

    private static List<String> sanitizeRlsRoles(List<String> rlsRoles) {
        if (rlsRoles == null) {
            return new ArrayList<>();
        }
        return new ArrayList<>(rlsRoles.stream().filter(RlsRoleService::isRlsRoleKey).distinct().sorted().toList());
    }

    private boolean haveRlsRolesChanged(List<String> oldRlsRoles, List<String> newRlsRoles) {
        Set<String> oldKeys = oldRlsRoles != null ? new HashSet<>(oldRlsRoles) : Collections.emptySet();
        Set<String> newKeys = newRlsRoles != null ? new HashSet<>(newRlsRoles) : Collections.emptySet();
        return !oldKeys.equals(newKeys);
    }

    @Transactional
    public void delete(UUID id) {
        // Get group before deletion to sync users
        Optional<DashboardGroupEntity> entity = dashboardGroupRepository.findById(id);
        if (entity.isPresent()) {
            DashboardGroupEntity group = entity.get();
            String contextKey = group.getContextKey();
            Set<String> userIds = group.getUsers() != null
                    ? group.getUsers().stream().map(DashboardGroupUserEntry::getId).collect(Collectors.toSet())
                    : Collections.emptySet();

            auditMembershipChanges(contextKey, group.getName(), group.getUsers(), null, null);
            dashboardGroupRepository.deleteById(id);

            // Sync affected users to Superset after transaction commits
            if (!userIds.isEmpty()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        for (String userId : userIds) {
                            eventPublisher.publishEvent(new UserDashboardSyncEvent(UUID.fromString(userId), contextKey));
                        }
                    }
                });
            }
        } else {
            dashboardGroupRepository.deleteById(id);
        }
    }

    @Transactional(readOnly = true)
    public List<DashboardGroupMembershipDto> getDashboardGroupMembership(UUID userId, String contextKey) {
        List<DashboardGroupEntity> groups = findAllGroupsByContextKeyInternal(contextKey);
        String userIdStr = userId.toString();
        return groups.stream().map(group -> {
            boolean isMember = group.getUsers() != null &&
                    group.getUsers().stream().anyMatch(u -> userIdStr.equals(u.getId()));
            List<String> dashboardTitles = group.getEntries() != null
                    ? group.getEntries().stream().map(DashboardGroupEntry::getDashboardTitle).toList()
                    : Collections.emptyList();
            List<String> rlsRoles = group.getRlsRoles() != null ? group.getRlsRoles() : Collections.emptyList();
            return new DashboardGroupMembershipDto(group.getId().toString(), group.getName(), isMember, dashboardTitles, rlsRoles);
        }).toList();
    }

    /**
     * Updates dashboard group memberships for a user based on selected group IDs
     */
    @Transactional
    public void updateDashboardGroupMemberships(UUID userId, Map<String, List<String>> selectedDashboardGroupIdsForUser) {
        if (selectedDashboardGroupIdsForUser == null) {
            return;
        }
        UserEntity userEntity = userRepository.getByIdOrAuthId(userId.toString());
        if (userEntity == null) {
            log.error("User with id {} not found", userId);
            return;
        }
        String userIdStr = userId.toString();

        for (Map.Entry<String, List<String>> entry : selectedDashboardGroupIdsForUser.entrySet()) {
            String contextKey = entry.getKey();
            String userRoleName = getUserRoleForContext(userId, contextKey);

            if (userRoleName == null || !ELIGIBLE_ROLE_NAMES.contains(userRoleName)) {
                log.warn("Skipping dashboard group update for user {} in context '{}' — role '{}' is not eligible",
                        userIdStr, contextKey, userRoleName);
                continue;
            }

            DashboardGroupUserEntry userEntry = createDashboardGroupUserEntry(userIdStr, userEntity, userRoleName);
            processContextGroupMemberships(userIdStr, userEntry, contextKey, entry.getValue());
        }
    }

    private String getUserRoleForContext(UUID userId, String contextKey) {
        return userContextRoleRepository.findRoleNameByUserIdAndContextKey(userId, contextKey)
                .orElse(null);
    }

    private DashboardGroupUserEntry createDashboardGroupUserEntry(String userIdStr, UserEntity userEntity, String roleName) {
        DashboardGroupUserEntry userEntry = new DashboardGroupUserEntry();
        userEntry.setId(userIdStr);
        userEntry.setEmail(userEntity.getEmail());
        userEntry.setFirstName(userEntity.getFirstName());
        userEntry.setLastName(userEntity.getLastName());
        userEntry.setRoleName(roleName);
        return userEntry;
    }

    private void processContextGroupMemberships(String userIdStr, DashboardGroupUserEntry userEntry, String contextKey, List<String> selectedGroupIdsList) {
        Set<String> selectedGroupIds = new HashSet<>(selectedGroupIdsList != null ? selectedGroupIdsList : Collections.emptyList());
        List<DashboardGroupEntity> allGroupsInContext = findAllGroupsByContextKeyInternal(contextKey);
        for (DashboardGroupEntity group : allGroupsInContext) {
            updateUserMembershipInGroup(userIdStr, userEntry, group, selectedGroupIds, contextKey);
        }
    }

    private void updateUserMembershipInGroup(String userIdStr, DashboardGroupUserEntry userEntry, DashboardGroupEntity group, Set<String> selectedGroupIds, String contextKey) {
        String groupId = group.getId().toString();
        boolean shouldBeMember = selectedGroupIds.contains(groupId);
        boolean isCurrentlyMember = group.getUsers() != null &&
                group.getUsers().stream().anyMatch(u -> userIdStr.equals(u.getId()));

        if (shouldBeMember && !isCurrentlyMember) {
            addUserToGroup(userIdStr, userEntry, group, contextKey);
        } else if (!shouldBeMember && isCurrentlyMember) {
            removeUserFromGroup(userIdStr, group, contextKey);
        }
    }

    private void addUserToGroup(String userIdStr, DashboardGroupUserEntry userEntry, DashboardGroupEntity group, String contextKey) {
        if (group.getUsers() == null) {
            group.setUsers(new ArrayList<>());
        }
        group.getUsers().add(userEntry);
        saveGroupInternal(group);
        log.info("Added user {} to dashboard group '{}' in context '{}'", userIdStr, group.getName(), contextKey);
    }

    private void removeUserFromGroup(String userIdStr, DashboardGroupEntity group, String contextKey) {
        group.getUsers().removeIf(u -> userIdStr.equals(u.getId()));
        saveGroupInternal(group);
        log.info("Removed user {} from dashboard group '{}' in context '{}'", userIdStr, group.getName(), contextKey);
    }

    @Transactional(readOnly = true)
    public List<DashboardGroupDomainUserDto> getEligibleUsersForDomain(String contextKey) {
        List<UserContextRoleEntity> userContextRoles = userContextRoleRepository.findByContextKeyAndRoleNames(contextKey, ELIGIBLE_ROLE_NAMES);
        return userContextRoles.stream()
                .map(ucr -> new DashboardGroupDomainUserDto(
                        ucr.getUser().getId().toString(),
                        ucr.getUser().getEmail(),
                        ucr.getUser().getFirstName(),
                        ucr.getUser().getLastName(),
                        ucr.getRole().getName().name()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<DashboardGroupDomainUserDto> getEligibleUsersForDomainPaginated(String contextKey, Pageable pageable, String search) {
        Page<UserContextRoleEntity> userContextRolesPage;
        if (search == null || search.isEmpty()) {
            userContextRolesPage = userContextRoleRepository.findByContextKeyAndRoleNamesPaginated(contextKey, ELIGIBLE_ROLE_NAMES, pageable);
        } else {
            userContextRolesPage = userContextRoleRepository.findByContextKeyAndRoleNamesWithSearchPaginated(contextKey, ELIGIBLE_ROLE_NAMES, search, pageable);
        }
        return userContextRolesPage.map(ucr -> new DashboardGroupDomainUserDto(
                ucr.getUser().getId().toString(),
                ucr.getUser().getEmail(),
                ucr.getUser().getFirstName(),
                ucr.getUser().getLastName(),
                ucr.getRole().getName().name()
        ));
    }

    /**
     * Removes a user from all dashboard groups in a specific data domain.
     * This should be called when a user's role changes to something other than
     * DATA_DOMAIN_VIEWER or DATA_DOMAIN_BUSINESS_SPECIALIST.
     *
     * @param userId     the ID of the user to remove
     * @param contextKey the context key (data domain) from which to remove the user
     */
    @Transactional
    public void removeUserFromDashboardGroupsInDomain(String userId, String contextKey) {
        List<DashboardGroupEntity> groups = dashboardGroupRepository.findByContextKeyAndUserId(contextKey, userId);
        for (DashboardGroupEntity group : groups) {
            if (group.getUsers() != null) {
                group.getUsers().removeIf(user -> userId.equals(user.getId()));
                dashboardGroupRepository.save(group);
                log.info("Removed user {} from dashboard group '{}' in domain '{}'", userId, group.getName(), contextKey);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<DashboardGroupEntity> findAllGroupsByContextKey(String contextKey) {
        return findAllGroupsByContextKeyInternal(contextKey);
    }

    @Transactional(readOnly = true)
    public List<DashboardGroupEntity> findGroupsByContextKeyAndUserId(String contextKey, String userId) {
        return dashboardGroupRepository.findByContextKeyAndUserId(contextKey, userId);
    }

    @Transactional
    public void saveGroup(DashboardGroupEntity group) {
        saveGroupInternal(group);
    }

    @Transactional
    public void cleanupStaleDashboardsInGroups(String contextKey, Set<Integer> validDashboardIds) {
        List<DashboardGroupEntity> groups = dashboardGroupRepository.findAllByContextKey(contextKey);
        for (DashboardGroupEntity group : groups) {
            if (group.getEntries() != null) {
                int originalSize = group.getEntries().size();
                group.getEntries().removeIf(entry -> !validDashboardIds.contains(entry.getDashboardId()));
                if (group.getEntries().size() < originalSize) {
                    dashboardGroupRepository.save(group);
                    log.info("Cleaned up {} stale dashboard entries from group '{}' in context '{}'",
                            originalSize - group.getEntries().size(), group.getName(), contextKey);
                }
            }
        }
    }

    // ===== Internal methods (no @Transactional - use parent transaction) =====

    private List<DashboardGroupEntity> findAllGroupsByContextKeyInternal(String contextKey) {
        return dashboardGroupRepository.findAllByContextKey(contextKey);
    }

    private void saveGroupInternal(DashboardGroupEntity group) {
        dashboardGroupRepository.save(group);
    }
}
