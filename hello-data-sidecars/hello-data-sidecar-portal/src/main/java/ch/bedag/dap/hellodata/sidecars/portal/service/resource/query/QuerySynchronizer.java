package ch.bedag.dap.hellodata.sidecars.portal.service.resource.query;

import ch.bedag.dap.hellodata.commons.SlugifyUtil;
import ch.bedag.dap.hellodata.commons.metainfomodel.entity.HdContextEntity;
import ch.bedag.dap.hellodata.commons.metainfomodel.repository.HdContextRepository;
import ch.bedag.dap.hellodata.commons.metainfomodel.service.MetaInfoResourceService;
import ch.bedag.dap.hellodata.commons.sidecars.context.HdContextType;
import ch.bedag.dap.hellodata.commons.sidecars.events.RequestReplySubject;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.query.response.superset.SupersetQuery;
import ch.bedag.dap.hellodata.portalcommon.query.entity.QueryEntity;
import ch.bedag.dap.hellodata.portalcommon.query.repository.QueryRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.nats.client.Connection;
import io.nats.client.Message;
import lombok.AllArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@Log4j2
@Service
@AllArgsConstructor
public class QuerySynchronizer {

    private static final int PAGE_SIZE = 1000;
    // Pages can hold fewer than PAGE_SIZE queries when the superset sidecar cuts them to fit the NATS max payload,
    // so a run is limited by the number of queries read, MAX_PAGES only guards against an endless loop
    private static final int MAX_QUERIES_PER_RUN = PAGE_SIZE * 40;
    private static final int MAX_PAGES = 1000;
    private static final int RETENTION_DAYS = 365;

    private final HdContextRepository contextRepository;
    private final QueryRepository queryRepository;
    private final MetaInfoResourceService metaInfoResourceService;
    private final Connection connection;
    private final ObjectMapper objectMapper;

    @Scheduled(timeUnit = TimeUnit.MINUTES,
            fixedDelayString = "${hello-data.synchronize-query-in-minutes:60}",
            initialDelayString = "${hello-data.synchronize-query.initial-delay-minutes:2}")
    @Transactional
    public void synchronizeQueriesFromSupersets() {
        List<HdContextEntity> dataDomains = contextRepository.findAllByTypeIn(List.of(HdContextType.DATA_DOMAIN));
        log.debug("Synchronizing queries from data domains {}", String.join(" : ", dataDomains.stream().map(HdContextEntity::getName).toList()));
        for (HdContextEntity contextEntity : dataDomains) {
            log.info("Started synchronizing queries for data domain {}", contextEntity.getName());
            List<SupersetQuery> queries;
            try {
                queries = fetchQueries(contextEntity.getContextKey());
            } catch (RuntimeException e) {
                log.error("[fetchQueries] Could not fetch queries for data domain {}, they will be fetched on the next run", contextEntity.getName(), e);
                continue;
            }
            for (SupersetQuery supersetQuery : queries) {
                saveQuery(contextEntity, supersetQuery);
            }
            log.info("Finished synchronizing queries for data domain {}", contextEntity.getName());

        }
    }

    private void saveQuery(HdContextEntity contextEntity, SupersetQuery supersetQuery) {
        log.debug("Processing query: {}", supersetQuery);
        QueryEntity queryEntity = new QueryEntity();
        queryEntity.setContextKey(contextEntity.getContextKey());
        LocalDateTime localDateTime = supersetQuery.getChangedOn();
        OffsetDateTime offsetDateTime = localDateTime.atOffset(ZoneOffset.UTC);
        queryEntity.setChangedOn(offsetDateTime);
        queryEntity.setDatabaseName(supersetQuery.getDatabase() != null ? supersetQuery.getDatabase().getDatabaseName() : null);
        queryEntity.setTrackingUrl(supersetQuery.getTrackingUrl());
        queryEntity.setTmpTableName(supersetQuery.getTmpTableName());
        queryEntity.setStatus(supersetQuery.getStatus());
        queryEntity.setStartTime(supersetQuery.getStartTime());
        queryEntity.setEndTime(supersetQuery.getEndTime());
        try {
            queryEntity.setSqlTables(objectMapper.writeValueAsString(supersetQuery.getSqlTables()));
        } catch (JsonProcessingException e) {
            throw new RuntimeException("Could not parse json string", e); //NOSONAR
        }
        queryEntity.setSql(supersetQuery.getSql());
        queryEntity.setSchema(supersetQuery.getSchema());
        queryEntity.setRows(supersetQuery.getRows());
        queryEntity.setSubsystemId(supersetQuery.getId());
        queryEntity.setExecutedSql(supersetQuery.getExecutedSql());
        queryEntity.setTabName(supersetQuery.getTabName());
        if (supersetQuery.getUser() != null) {
            queryEntity.setUserFullname(supersetQuery.getUser().getFirstName() + " " + supersetQuery.getUser().getLastName());
        }
        Optional<QueryEntity> found = queryRepository.findByContextKeyAndSubsystemId(contextEntity.getContextKey(), supersetQuery.getId());
        if (found.isPresent()) {
            QueryEntity existingQuery = found.get();
            log.debug("Updating query {}", existingQuery);
            queryEntity.setId(existingQuery.getId());
        }
        queryRepository.save(queryEntity);
    }

    @Scheduled(cron = "${hello-data.cleanup-query-cron:0 0 3 * * *}")
    @Transactional
    public void cleanupOldQueries() {
        OffsetDateTime cutoff = OffsetDateTime.now(ZoneOffset.UTC).minusDays(RETENTION_DAYS);
        int deleted = queryRepository.deleteByChangedOnBefore(cutoff);
        log.info("[cleanupQueries] Deleted {} query entries older than {} days (before {})", deleted, RETENTION_DAYS, cutoff);
    }

    private List<SupersetQuery> fetchQueries(String contextKey) {
        try {
            String supersetInstanceName = metaInfoResourceService.findSupersetInstanceNameByContextKey(contextKey);
            String subject = SlugifyUtil.slugify(supersetInstanceName + RequestReplySubject.GET_QUERY_LIST.getSubject());
            log.debug("[fetchQueries] Sending request to subject: {}", subject);

            // The first sync only goes back as far as the cleanup would keep the queries
            OffsetDateTime cursor = queryRepository.findFirstByContextKeyOrderByChangedOnDesc(contextKey)
                    .map(QueryEntity::getChangedOn)
                    .orElseGet(() -> OffsetDateTime.now(ZoneOffset.UTC).minusDays(RETENTION_DAYS));

            // Keyset paging: always the first page, after the newest changed_on read so far. Offsets would skip a query
            // whenever another one finishes during the run, because its new changed_on moves it to the end of the list.
            Map<Integer, SupersetQuery> allQueries = new LinkedHashMap<>();
            for (int page = 0; page < MAX_PAGES && allQueries.size() < MAX_QUERIES_PER_RUN; page++) {
                ObjectNode filterNode = objectMapper.createObjectNode();
                filterNode.putArray("filters").add(changedOnAfterFilter(cursor));
                filterNode.put("page", 0);
                filterNode.put("pageSize", PAGE_SIZE);
                QueryPage queryPage = fetchQueriesPage(subject, filterNode, contextKey, page);
                // queries at the cursor are fetched again on purpose, keep the latest version of each
                queryPage.queries().forEach(query -> {
                    allQueries.remove(query.getId());
                    allQueries.put(query.getId(), query);
                });
                cursor = nextCursor(queryPage, cursor, contextKey);
                if (cursor == null) {
                    break;
                }
            }
            log.debug("[fetchQueries] Fetched total of {} queries for contextKey={}", allQueries.size(), contextKey);
            return new ArrayList<>(allQueries.values());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Thread was interrupted when fetching queries from the superset instance " + contextKey, e); //NOSONAR
        } catch (JsonProcessingException e) {
            throw new RuntimeException("Error fetching queries from the superset instance " + contextKey, e); //NOSONAR
        }
    }

    /**
     * @return the cursor for the next page, or null when there are no more pages to fetch
     */
    private OffsetDateTime nextCursor(QueryPage queryPage, OffsetDateTime cursor, String contextKey) {
        List<SupersetQuery> pageResults = queryPage.queries();
        if (pageResults.isEmpty() || (pageResults.size() < PAGE_SIZE && !queryPage.truncated())) {
            return null;
        }
        OffsetDateTime newestChangedOn = pageResults.stream()
                .map(query -> query.getChangedOn().atOffset(ZoneOffset.UTC))
                .max(Comparator.naturalOrder())
                .orElse(cursor);
        if (!newestChangedOn.isAfter(cursor)) {
            log.warn("[fetchQueries] More queries share changed_on {} than fit into one page ({}) for contextKey={}, stopping this run", cursor, pageResults.size(), contextKey);
            return null;
        }
        return newestChangedOn;
    }

    /**
     * Superset filters can only be combined with AND, so there is no (changed_on, id) tie-breaker. Starting one millisecond
     * before the cursor fetches the queries sharing its changed_on again instead of skipping them, the upsert by
     * subsystemId takes care of the duplicates.
     */
    private ObjectNode changedOnAfterFilter(OffsetDateTime cursor) {
        ObjectNode changedOnFilter = objectMapper.createObjectNode();
        changedOnFilter.put("col", "changed_on");
        changedOnFilter.put("opr", "gt");
        changedOnFilter.put("value", cursor.truncatedTo(ChronoUnit.MILLIS).minus(1, ChronoUnit.MILLIS).format(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS")));
        return changedOnFilter;
    }

    /**
     * @param truncated the superset sidecar cut the page to stay below the NATS max payload, more queries follow it
     */
    private record QueryPage(List<SupersetQuery> queries, boolean truncated) {
    }

    private QueryPage fetchQueriesPage(String subject, ObjectNode filterNode, String contextKey, int page)
            throws JsonProcessingException, InterruptedException {
        byte[] requestBytes = objectMapper.writeValueAsString(filterNode).getBytes(StandardCharsets.UTF_8);
        Message reply = connection.request(subject, requestBytes, Duration.ofSeconds(60));
        if (reply == null || reply.getData() == null) {
            if (reply != null) {
                reply.ack();
            }
            throw new RuntimeException("No reply from superset instance for contextKey=" + contextKey + " for page " + page); //NOSONAR
        }
        reply.ack();
        String content = new String(reply.getData(), StandardCharsets.UTF_8);
        try {
            JsonNode responseNode = objectMapper.readTree(content);
            if (responseNode.has("error")) {
                throw new RuntimeException("Error response from superset instance for contextKey=" + contextKey + " for page " + page + ": " //NOSONAR
                        + responseNode.get("error").asText());
            }
            if (responseNode.has("result")) {
                List<SupersetQuery> pageResults = objectMapper.readValue(
                        responseNode.get("result").toString(), new TypeReference<>() {
                        });
                int totalCount = responseNode.has("count") ? responseNode.get("count").asInt() : 0;
                boolean truncated = responseNode.path("truncated").asBoolean(false);
                log.debug("[fetchQueries] Page {} returned {} results (total count: {}, truncated: {})", page, pageResults.size(), totalCount, truncated);
                return new QueryPage(pageResults, truncated);
            }
            // Legacy response: plain JSON array (no pagination support on responder)
            return new QueryPage(objectMapper.readValue(content, new TypeReference<>() {
            }), false);
        } catch (JsonProcessingException e) {
            log.error("[fetchQueries] Non-JSON response from superset instance for contextKey={}: {}", contextKey, content, e);
            throw e;
        }
    }
}
