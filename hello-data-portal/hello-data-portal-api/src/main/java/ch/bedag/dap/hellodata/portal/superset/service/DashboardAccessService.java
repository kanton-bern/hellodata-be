package ch.bedag.dap.hellodata.portal.superset.service;

import ch.bedag.dap.hellodata.commons.metainfomodel.entity.HdContextEntity;
import ch.bedag.dap.hellodata.commons.metainfomodel.repository.HdContextRepository;
import ch.bedag.dap.hellodata.portal.superset.data.DashboardAccessDto;
import ch.bedag.dap.hellodata.portal.user.service.UserService;
import ch.bedag.dap.hellodata.portalcommon.role.entity.relation.UserContextRoleEntity;
import ch.bedag.dap.hellodata.commons.security.SecurityUtils;
import ch.bedag.dap.hellodata.portalcommon.dashboard_access.entity.DashboardAccessEntity;
import ch.bedag.dap.hellodata.portalcommon.dashboard_access.repository.DashboardAccessRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.apache.commons.lang3.StringUtils;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Log4j2
@Service
@RequiredArgsConstructor
public class DashboardAccessService {

    private final DashboardAccessRepository dashboardAccessRepository;
    private final HdContextRepository hdContextRepository;
    private final UserService userService;

    @Transactional(readOnly = true)
    public Page<DashboardAccessDto> findDashboardAccess(String contextKey, Pageable pageable, String search) {
        Page<DashboardAccessEntity> allByContextKeyPageable;
        if (StringUtils.isNotBlank(contextKey)) {
            userService.validateUserHasAccessToContext(contextKey, "User doesn't have permissions to view the dashboard access of this data domain");
            allByContextKeyPageable = fetchByContextKey(contextKey, pageable, search);
        } else if (SecurityUtils.isSuperuser()) {
            allByContextKeyPageable = fetchAll(pageable, search);
        } else {
            allByContextKeyPageable = fetchInCurrentUserContexts(pageable, search);
        }
        List<HdContextEntity> allContexts = hdContextRepository.findAll();

        log.debug("Fetched dashboard access list {} for contextKey: {} and search: {}", allByContextKeyPageable, contextKey, search);
        return allByContextKeyPageable.map(dashboardAccessEntity -> {
            DashboardAccessDto dto = new DashboardAccessDto();
            dto.setContextKey(dashboardAccessEntity.getContextKey());
            dto.setId(dashboardAccessEntity.getId());
            dto.setDttm(dashboardAccessEntity.getDttm().toInstant().toEpochMilli());
            dto.setUsername(dashboardAccessEntity.getUsername());
            dto.setUserFullname(dashboardAccessEntity.getUserFullname());
            dto.setUserId(dashboardAccessEntity.getUserId());

            dto.setDashboardId(dashboardAccessEntity.getDashboardId());
            dto.setDashboardSlug(dashboardAccessEntity.getDashboardSlug());
            dto.setDashboardTitle(dashboardAccessEntity.getDashboardTitle());
            dto.setJson(dashboardAccessEntity.getJson());
            dto.setReferrer(dashboardAccessEntity.getReferrer());
            HdContextEntity hdContextEntity = allContexts.stream().filter(ctx -> ctx.getContextKey().equals(dto.getContextKey())).findFirst().orElse(null);
            if (hdContextEntity != null) {
                dto.setContextName(hdContextEntity.getName());
            }
            return dto;
        });
    }

    private Page<DashboardAccessEntity> fetchAll(Pageable pageable, String search) {
        Page<DashboardAccessEntity> allByContextKeyPageable;
        if (StringUtils.isNotBlank(search)) {
            allByContextKeyPageable = dashboardAccessRepository.findAll(pageable, search);
        } else {
            allByContextKeyPageable = dashboardAccessRepository.findAll(pageable);
        }
        return allByContextKeyPageable;
    }

    /** No data domain selected: a non-superuser only sees the data domains they have a role in. */
    private Page<DashboardAccessEntity> fetchInCurrentUserContexts(Pageable pageable, String search) {
        Set<String> contextKeys = userService.getCurrentUserDataDomainRolesWithoutNone().stream()
                .map(UserContextRoleEntity::getContextKey)
                .collect(Collectors.toSet());
        if (contextKeys.isEmpty()) {
            return Page.empty(pageable);
        }
        if (StringUtils.isNotBlank(search)) {
            return dashboardAccessRepository.findAllInContexts(pageable, contextKeys, search);
        }
        return dashboardAccessRepository.findAllByContextKeyIn(pageable, contextKeys);
    }

    private Page<DashboardAccessEntity> fetchByContextKey(String contextKey, Pageable pageable, String search) {
        Page<DashboardAccessEntity> allByContextKeyPageable;
        if (StringUtils.isNotBlank(search)) {
            allByContextKeyPageable = dashboardAccessRepository.findAll(pageable, contextKey, search);
        } else {
            allByContextKeyPageable = dashboardAccessRepository.findAllByContextKey(pageable, contextKey);
        }
        return allByContextKeyPageable;
    }
}
