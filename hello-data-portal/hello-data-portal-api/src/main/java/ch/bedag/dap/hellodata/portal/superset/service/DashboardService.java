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

import ch.bedag.dap.hellodata.commons.SlugifyUtil;
import ch.bedag.dap.hellodata.commons.metainfomodel.entity.HdContextEntity;
import ch.bedag.dap.hellodata.commons.metainfomodel.entity.MetaInfoResourceEntity;
import ch.bedag.dap.hellodata.commons.metainfomodel.repository.HdContextRepository;
import ch.bedag.dap.hellodata.commons.metainfomodel.service.MetaInfoResourceService;
import ch.bedag.dap.hellodata.commons.security.SecurityUtils;
import ch.bedag.dap.hellodata.commons.sidecars.events.RequestReplySubject;
import ch.bedag.dap.hellodata.commons.sidecars.modules.ModuleResourceKind;
import ch.bedag.dap.hellodata.commons.sidecars.modules.ModuleType;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.DashboardResource;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.DashboardUpload;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.dashboard.response.superset.SupersetDashboard;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.user.UserResource;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.user.data.SubsystemRole;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.user.data.SubsystemUser;
import ch.bedag.dap.hellodata.portal.dashboard_comment.service.DashboardCommentService;
import ch.bedag.dap.hellodata.portal.superset.data.SupersetDashboardDto;
import ch.bedag.dap.hellodata.portal.superset.data.SupersetDashboardWithMetadataDto;
import ch.bedag.dap.hellodata.portal.superset.data.UpdateSupersetDashboardMetadataDto;
import ch.bedag.dap.hellodata.portal.superset.entity.DashboardMetadataEntity;
import ch.bedag.dap.hellodata.portal.superset.repository.DashboardMetadataRepository;
import ch.bedag.dap.hellodata.portal.user.service.UserService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.nats.client.Connection;
import io.nats.client.Message;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.apache.commons.collections4.CollectionUtils;
import org.modelmapper.ModelMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.function.Consumer;
import java.util.stream.Collectors;

@Log4j2
@Service
@RequiredArgsConstructor
public class DashboardService {

    private static final int HALF_MB = 512 * 1024;

    private final MetaInfoResourceService metaInfoResourceService;
    private final DashboardMetadataRepository dashboardMetadataRepository;
    private final HdContextRepository contextRepository;
    private final ModelMapper modelMapper;
    private final Connection connection;
    private final ObjectMapper objectMapper;
    private final DashboardCommentService dashboardCommentService;
    private final UserService userService;

    /**
     * Reuse the per-dashboard RBAC gate: the (instanceName, dashboardId) must be one of the
     * dashboards the current user may see, or the PDF export would be a data-leak bypass.
     */
    @Transactional(readOnly = true)
    public void assertCurrentUserMayAccess(String instanceName, long dashboardId) {
        assertMayAccess(currentUserAccessIndex(), instanceName, dashboardId);
    }

    /** Same check as {@link #assertCurrentUserMayAccess} against an index the caller already built. */
    public void assertMayAccess(DashboardAccessIndex accessIndex, String instanceName, long dashboardId) {
        if (!accessIndex.contains(instanceName, dashboardId)) {
            log.warn("User {} attempted to access dashboard {}/{} without access", SecurityUtils.getCurrentUserEmail(), instanceName, dashboardId);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No access to the requested dashboard");
        }
    }

    /**
     * The dashboards the current user may open, as a lookup index. Uses the same RBAC rules as
     * {@link #fetchMyDashboards()} but skips the per-dashboard context and metadata queries, so it is
     * cheap enough to build once per request and reuse for every check in that request.
     */
    @Transactional(readOnly = true)
    public DashboardAccessIndex currentUserAccessIndex() {
        DashboardAccessIndex.Builder builder = DashboardAccessIndex.builder();
        forEachAccessibleDashboard(accessible -> builder.add(accessible.dashboardResource().getInstanceName(), accessible.metaInfoResource().getContextKey(), accessible.dashboard().getId()));
        return builder.build();
    }

    @Transactional(readOnly = true)
    public Set<SupersetDashboardDto> fetchMyDashboards() {
        Set<SupersetDashboardDto> dashboardsWithAccess = new HashSet<>();
        forEachAccessibleDashboard(accessible -> dashboardsWithAccess.add(toDashboardDto(accessible)));
        return dashboardsWithAccess;
    }

    /** One RBAC match: the current user may open {@code dashboard} through one of its roles. */
    private record AccessibleDashboard(MetaInfoResourceEntity metaInfoResource, DashboardResource dashboardResource, SupersetDashboard dashboard,
                                       String instanceUrl, boolean isAdmin, boolean isEditor, boolean isViewer) {
    }

    /** Single owner of the dashboard RBAC rules; both the DTO list and the access index are built from it. */
    private void forEachAccessibleDashboard(Consumer<AccessibleDashboard> sink) {
        String currentUserEmail = SecurityUtils.getCurrentUserEmail();
        List<MetaInfoResourceEntity> metaInfoResources = metaInfoResourceService.findAllByModuleTypeAndKind(ModuleType.SUPERSET, ModuleResourceKind.HELLO_DATA_DASHBOARDS);
        for (MetaInfoResourceEntity metaInfoResource : metaInfoResources) {
            if (metaInfoResource.getMetainfo() instanceof DashboardResource dashboardResource) {
                fetchDashboardsFromMetainfoResources(currentUserEmail, metaInfoResource, dashboardResource, sink);
            }
        }
    }

    private void fetchDashboardsFromMetainfoResources(String currentUserEmail, MetaInfoResourceEntity metaInfoResource, DashboardResource dashboardResource,
                                                      Consumer<AccessibleDashboard> sink) {
        List<SupersetDashboard> dashboards = CollectionUtils.emptyIfNull(dashboardResource.getData()).stream().filter(SupersetDashboard::isPublished).toList();
        String instanceName = dashboardResource.getInstanceName();
        UserResource userResource =
                metaInfoResourceService.findByModuleTypeInstanceNameAndKind(ModuleType.SUPERSET, instanceName, ModuleResourceKind.HELLO_DATA_USERS, UserResource.class);
        Optional<SubsystemUser> subsystemUserFound =
                CollectionUtils.emptyIfNull(userResource.getData()).stream().filter(u -> u.getEmail().equalsIgnoreCase(currentUserEmail)).findFirst();
        if (subsystemUserFound.isPresent()) {
            SubsystemUser assignedUser = subsystemUserFound.get();
            List<SubsystemRole> userRoles = assignedUser.getRoles();
            Set<String> rolesOfCurrentUser = userRoles.stream().map(SubsystemRole::getName).collect(Collectors.toSet());
            log.debug("Roles for current user: {}, role: {}", currentUserEmail, rolesOfCurrentUser);
            boolean isAdmin = userRoles.stream().anyMatch(role -> role.getName().equalsIgnoreCase(SlugifyUtil.BI_ADMIN_ROLE_NAME));
            boolean isEditor = userRoles.stream().anyMatch(role -> role.getName().equalsIgnoreCase(SlugifyUtil.BI_EDITOR_ROLE_NAME));
            String instanceUrl = metaInfoResourceService.findInstanceUrl(ModuleType.SUPERSET, dashboardResource.getInstanceName());
            for (SupersetDashboard dashboard : dashboards) {
                Set<String> dashboardRoles = dashboard.getRoles().stream().map(SubsystemRole::getName).collect(Collectors.toSet());
                log.debug("Instance: '{}', Dashboard: '{}', requires any of following roles: {}", instanceName, dashboard.getDashboardTitle(), dashboardRoles);
                for (String dashboardRole : dashboardRoles) {
                    boolean isViewer = rolesOfCurrentUser.contains(dashboardRole);
                    log.debug("Checking RBAC roles, dashboard role: {}, isAdmin: {}, isEditor: {}, isViewer: {}", dashboardRole, isAdmin, isEditor, isViewer);
                    if (isAdmin || isEditor || isViewer) { // ensure only RBAC roles are allowed (starting with D_ ...)
                        sink.accept(new AccessibleDashboard(metaInfoResource, dashboardResource, dashboard, instanceUrl, isAdmin, isEditor, isViewer));
                    }
                }
            }
        }
    }

    private SupersetDashboardWithMetadataDto toDashboardDto(AccessibleDashboard accessible) {
        HdContextEntity context = contextRepository.getByContextKey(accessible.metaInfoResource().getContextKey()).orElse(null);
        String contextName = context != null ? context.getName() : null;
        UUID contextId = context != null ? context.getId() : null;
        String contextKey = context != null ? context.getContextKey() : null;
        String instanceName = accessible.dashboardResource().getInstanceName();
        SupersetDashboardWithMetadataDto dashboardDto =
                new SupersetDashboardWithMetadataDto(accessible.dashboard(), instanceName, accessible.instanceUrl(), accessible.isAdmin(), accessible.isEditor(),
                        accessible.isViewer(), contextName, contextId, contextKey);
        fetchMetadata(instanceName, accessible.dashboard(), dashboardDto);
        log.debug("Adding dashboard {}", dashboardDto);
        return dashboardDto;
    }

    private void fetchMetadata(String instanceName, SupersetDashboard dashboard, SupersetDashboardWithMetadataDto dashboardDto) {
        String changedOnUtc = dashboard.getChangedOnUtc();
        long changedOnUtcInSuperset = 0;
        if (changedOnUtc != null) {
            changedOnUtc = changedOnUtc.substring(0, 26) + "Z";
            changedOnUtcInSuperset = Instant.parse(changedOnUtc).toEpochMilli();
            dashboardDto.setModified(changedOnUtcInSuperset);
        }
        Optional<DashboardMetadataEntity> bySubsystemIdAndInstanceName = dashboardMetadataRepository.findBySubsystemIdAndInstanceName(dashboard.getId(), instanceName);
        if (bySubsystemIdAndInstanceName.isPresent()) {
            DashboardMetadataEntity dashboardMetadataEntity = bySubsystemIdAndInstanceName.get();
            dashboardDto.setBusinessProcess(dashboardMetadataEntity.getBusinessProcess());
            dashboardDto.setDepartment(dashboardMetadataEntity.getDepartment());
            dashboardDto.setResponsibility(dashboardMetadataEntity.getResponsibility());
            dashboardDto.setDataAnalyst(dashboardMetadataEntity.getDataAnalyst());
            dashboardDto.setScheduled(dashboardMetadataEntity.getScheduled());
            dashboardDto.setDatasource(dashboardMetadataEntity.getDatasource());
            LocalDateTime lastAccessDate = dashboardMetadataEntity.getModifiedDate() != null ? dashboardMetadataEntity.getModifiedDate() : dashboardMetadataEntity.getCreatedDate();
            ZonedDateTime zdt = ZonedDateTime.of(lastAccessDate, ZoneId.systemDefault());
            long metadataModifiedBy = zdt.toInstant().toEpochMilli();
            dashboardDto.setModified(Math.max(changedOnUtcInSuperset, metadataModifiedBy));
        }
    }

    @Transactional
    public void updateDashboard(String instanceName, int subsystemId, UpdateSupersetDashboardMetadataDto updateSupersetDashboardMetadataDto) {
        validateUserAllowedToUpdate(instanceName, subsystemId);

        Optional<DashboardMetadataEntity> bySubsystemIdAndInstanceName = dashboardMetadataRepository.findBySubsystemIdAndInstanceName(subsystemId, instanceName);
        DashboardMetadataEntity dashboardMetadataEntity;
        if (bySubsystemIdAndInstanceName.isPresent()) {
            dashboardMetadataEntity = bySubsystemIdAndInstanceName.get();
        } else {
            dashboardMetadataEntity = new DashboardMetadataEntity();
            dashboardMetadataEntity.setSubsystemId(subsystemId);
            dashboardMetadataEntity.setInstanceName(instanceName);
        }
        modelMapper.map(updateSupersetDashboardMetadataDto, dashboardMetadataEntity);
        dashboardMetadataRepository.save(dashboardMetadataEntity);
    }

    private void validateUserAllowedToUpdate(String instanceName, int subsystemId) {
        String currentUserEmail = SecurityUtils.getCurrentUserEmail();
        UserResource supersetUserResources =
                metaInfoResourceService.findByModuleTypeInstanceNameAndKind(ModuleType.SUPERSET, instanceName, ModuleResourceKind.HELLO_DATA_USERS, UserResource.class);
        DashboardResource supersetDashboardResources =
                metaInfoResourceService.findByModuleTypeInstanceNameAndKind(ModuleType.SUPERSET, instanceName, ModuleResourceKind.HELLO_DATA_DASHBOARDS, DashboardResource.class);
        Optional<SubsystemUser> currentUserFromSuperset =
                CollectionUtils.emptyIfNull(supersetUserResources.getData()).stream().filter(u -> u.getEmail().equalsIgnoreCase(currentUserEmail)).findFirst();
        Optional<SupersetDashboard> dashboardFromSuperset =
                CollectionUtils.emptyIfNull(supersetDashboardResources.getData()).stream().filter(d -> d.getId() == subsystemId).findFirst();
        if (dashboardFromSuperset.isEmpty()) {
            log.error("Could not find dashboard {} in superset {}", subsystemId, instanceName);
            throw new ResponseStatusException(HttpStatus.EXPECTATION_FAILED, "Dashboard with specified id not found in subsystem");
        }
        if (currentUserFromSuperset.isPresent()) {
            SubsystemUser subsystemUser = currentUserFromSuperset.get();
            List<SubsystemRole> userRoles = CollectionUtils.emptyIfNull(subsystemUser.getRoles()).stream().toList();
            boolean isAdmin = userRoles.stream().anyMatch(role -> role.getName().equalsIgnoreCase(SlugifyUtil.BI_ADMIN_ROLE_NAME));
            boolean isEditor = userRoles.stream().anyMatch(role -> role.getName().equalsIgnoreCase(SlugifyUtil.BI_EDITOR_ROLE_NAME));
            if (isAdmin || isEditor) {
                return;
            }
            log.error("Current user {} doesn't have rights to update dashboard {} in instance {}", currentUserEmail, subsystemId, instanceName);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "User is not allowed to update dashboard metadata");
        } else {
            log.error("Current user {} doesn't exist in superset {}", currentUserEmail, instanceName);
            throw new ResponseStatusException(HttpStatus.EXPECTATION_FAILED, "User with specified email not found in subsystem");
        }
    }

    public void uploadDashboardsFile(MultipartFile file, String contextKey, boolean prune) {
        userService.validateUserHasAccessToContext(contextKey, "User doesn't have permissions to import dashboards into this data domain");
        try (InputStream inputStream = file.getInputStream()) {
            String fileName = file.getName();

            String supersetInstanceName = metaInfoResourceService.findSupersetInstanceNameByContextKey(contextKey);
            String subject = SlugifyUtil.slugify(supersetInstanceName + RequestReplySubject.UPLOAD_DASHBOARDS_FILE.getSubject());
            String binaryFileId = UUID.randomUUID().toString();

            int chunkNumber = 0;
            int bytesRead;
            byte[] buffer = new byte[file.getSize() > HALF_MB ? HALF_MB : (int) file.getSize()];
            int bytesReadTotal = 0;
            while ((bytesRead = inputStream.read(buffer)) != -1) {
                bytesReadTotal += bytesRead;
                boolean isLastChunk = bytesReadTotal == file.getSize();
                log.info("Sending file to superset, bytes read total: {}, file size: {}", bytesReadTotal, file.getSize());
                DashboardUpload dashboardUpload = new DashboardUpload(Arrays.copyOf(buffer, bytesRead), ++chunkNumber, fileName, binaryFileId, isLastChunk, file.getSize(), prune);
                sendToSidecar(dashboardUpload, subject);
            }
            // The upload may have overwritten/pruned charts, so refresh the persisted permalink
            // liveness of dashboard comments for this context (asynchronous, best-effort).
            dashboardCommentService.refreshPointerStatusForContext(contextKey);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Error sending bytes to the superset instance " + contextKey, e); //NOSONAR
        } catch (IOException e) {
            throw new RuntimeException("Error sending bytes to the superset instance " + contextKey, e); //NOSONAR
        }
    }

    private void sendToSidecar(DashboardUpload dashboardUpload, String subject) throws InterruptedException, JsonProcessingException {
        log.debug("[uploadDashboardsFile] Sending request to subject: {}", subject);
        Duration timeout = (dashboardUpload.isPruneChartsAndDatasets() && dashboardUpload.isLastChunk()) ? Duration.ofMinutes(5) : Duration.ofSeconds(60);
        Message reply = connection.request(subject, objectMapper.writeValueAsString(dashboardUpload).getBytes(StandardCharsets.UTF_8), timeout);
        if (reply == null) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not upload dashboard. The reply is null, please verify superset sidecar or nats connection");
        }
        String responseContent = new String(reply.getData(), StandardCharsets.UTF_8);
        if ("OK".equalsIgnoreCase(responseContent)) {
            reply.ack();
            log.debug("[uploadDashboardsFile] Response received: {}", new String(reply.getData()));
        } else {
            log.warn("Reply is NOK, please verify the uploaded file: {}", responseContent);
            // The sidecar rejected the uploaded file (e.g. it is not a complete Superset export), so
            // this is a client error - return 400 with the reason instead of a generic server error.
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, toUploadErrorMessage(responseContent));
        }
    }

    /**
     * Strips the sidecar's diagnostic lines (temporary paths, unzip details) from a rejected upload reply,
     * keeping only the lines that tell the user what is wrong with the file.
     */
    static String toUploadErrorMessage(String sidecarReply) {
        List<String> reasons = sidecarReply == null ? List.of() : sidecarReply.lines()
                .map(String::trim)
                .filter(line -> !line.isEmpty())
                .filter(line -> !line.endsWith("validation error:"))
                .filter(line -> !line.startsWith("zipfile input:"))
                .filter(line -> !line.startsWith("export path"))
                .filter(line -> !line.startsWith("temporary export path"))
                .filter(line -> !line.startsWith("subfolders"))
                .toList();
        if (reasons.isEmpty()) {
            return "The uploaded file could not be imported";
        }
        return "The uploaded file could not be imported: " + String.join("; ", reasons);
    }
}
