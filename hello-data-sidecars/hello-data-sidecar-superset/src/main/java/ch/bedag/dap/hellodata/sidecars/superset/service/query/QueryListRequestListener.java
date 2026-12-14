package ch.bedag.dap.hellodata.sidecars.superset.service.query;

import ch.bedag.dap.hellodata.commons.SlugifyUtil;
import ch.bedag.dap.hellodata.commons.sidecars.events.RequestReplySubject;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.query.response.superset.SupersetQuery;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.query.response.superset.SupersetQueryResponse;
import ch.bedag.dap.hellodata.sidecars.superset.client.SupersetClient;
import ch.bedag.dap.hellodata.sidecars.superset.service.client.SupersetClientProvider;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.nats.client.Connection;
import io.nats.client.Dispatcher;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Log4j2
@Service
@RequiredArgsConstructor
public class QueryListRequestListener {

    private static final int DEFAULT_PAGE_SIZE = 1000;
    // Oldest first, so the portal watermark only moves over rows that were actually read
    private static final String ORDER_COLUMN = "changed_on";
    private static final String ORDER_DIRECTION = "asc";
    // Used when the server does not report its max_payload (NATS default is 1 MB)
    private static final long DEFAULT_MAX_PAYLOAD_BYTES = 1024L * 1024L;
    // Room for the response envelope ("count", "truncated") on top of the query rows
    private static final long RESERVED_BYTES = 16L * 1024L;
    static final String TRUNCATED_SQL_MARKER = "\n-- [HelloDATA] query text truncated, too large to synchronize";

    private final Connection natsConnection;
    private final SupersetClientProvider supersetClientProvider;
    private final ObjectMapper objectMapper;

    @Value("${hello-data.instance.name}")
    private String instanceName;

    @PostConstruct
    public void listenForRequests() {
        String supersetSidecarSubject = SlugifyUtil.slugify(instanceName + RequestReplySubject.GET_QUERY_LIST.getSubject());
        log.debug("/*-/*- Listening for messages on subject {}", supersetSidecarSubject);
        Dispatcher dispatcher = natsConnection.createDispatcher(msg -> {
            log.debug("\t-=-=-=-= Received message from NATS: {}", new String(msg.getData()));
            try {
                String jsonString = new String(msg.getData(), StandardCharsets.UTF_8);
                JsonElement jsonElement = JsonParser.parseString(jsonString);
                JsonArray filter;
                int page = 0;
                int pageSize = DEFAULT_PAGE_SIZE;

                if (jsonElement.isJsonObject()) {
                    JsonObject request = jsonElement.getAsJsonObject();
                    filter = request.has("filters") ? request.getAsJsonArray("filters") : new JsonArray();
                    if (request.has("page")) {
                        page = request.get("page").getAsInt();
                    }
                    if (request.has("pageSize")) {
                        pageSize = request.get("pageSize").getAsInt();
                    }
                } else if (jsonElement.isJsonArray()) {
                    // Backward compatible: legacy callers send a plain JSON array of filters
                    filter = jsonElement.getAsJsonArray();
                } else {
                    throw new IllegalStateException("Expected a JSON array or object but received: " + jsonString);
                }

                try (SupersetClient supersetClient = supersetClientProvider.getSupersetClientInstance()) {
                    SupersetQueryResponse queries = supersetClient.queriesFiltered(filter, page, pageSize, ORDER_COLUMN, ORDER_DIRECTION);

                    List<SupersetQuery> fetched = queries.getResult() == null ? List.of() : queries.getResult();
                    ArrayNode resultArray = fitIntoPayload(fetched, maxReplyBytes());
                    boolean truncated = resultArray.size() < fetched.size();
                    if (truncated) {
                        log.info("Query list page cut from {} to {} queries to stay below the NATS max payload", fetched.size(), resultArray.size());
                    }

                    ObjectNode responseNode = objectMapper.createObjectNode();
                    responseNode.set("result", resultArray);
                    responseNode.put("count", queries.getCount());
                    // tells the portal there are more queries after this page even though it holds fewer than pageSize
                    responseNode.put("truncated", truncated);

                    String result = objectMapper.writeValueAsString(responseNode);
                    natsConnection.publish(msg.getReplyTo(), result.getBytes(StandardCharsets.UTF_8));
                }
                msg.ack();
            } catch (URISyntaxException | IOException | RuntimeException e) {
                log.error("Error fetching query list", e);
                ObjectNode errorResponse = objectMapper.createObjectNode();
                errorResponse.put("error", e.getMessage());
                natsConnection.publish(msg.getReplyTo(), errorResponse.toString().getBytes(StandardCharsets.UTF_8));
                msg.ack();
            }
        });
        dispatcher.subscribe(supersetSidecarSubject);
    }

    /**
     * Takes queries from the start of the page (oldest first) while they fit into maxBytes. The rest is left for the next
     * request, the portal continues after the newest changed_on it received. A single query that is too large on its own
     * is still sent, with its sql and executed_sql shortened, so the sync can move past it.
     */
    private ArrayNode fitIntoPayload(List<SupersetQuery> queries, long maxBytes) throws JsonProcessingException {
        ArrayNode resultArray = objectMapper.createArrayNode();
        long usedBytes = 2; // []
        for (SupersetQuery query : queries) {
            JsonNode queryNode = objectMapper.valueToTree(query);
            long queryBytes = sizeOf(queryNode) + 1; // separating comma
            if (usedBytes + queryBytes > maxBytes) {
                if (!resultArray.isEmpty()) {
                    break;
                }
                queryNode = shortenSqlToFit(query, maxBytes - usedBytes);
                queryBytes = sizeOf(queryNode) + 1;
            }
            resultArray.add(queryNode);
            usedBytes += queryBytes;
        }
        return resultArray;
    }

    private JsonNode shortenSqlToFit(SupersetQuery query, long maxBytes) throws JsonProcessingException {
        log.warn("Query {} is larger than the NATS max payload, sending it with a shortened sql text", query.getId());
        JsonNode queryNode = objectMapper.valueToTree(query);
        while (sizeOf(queryNode) + 1 > maxBytes && (length(query.getSql()) > 0 || length(query.getExecutedSql()) > 0)) {
            query.setSql(halve(query.getSql()));
            query.setExecutedSql(halve(query.getExecutedSql()));
            queryNode = objectMapper.valueToTree(query);
        }
        return queryNode;
    }

    private static String halve(String sql) {
        if (sql == null || sql.isEmpty()) {
            return sql;
        }
        String text = sql.endsWith(TRUNCATED_SQL_MARKER) ? sql.substring(0, sql.length() - TRUNCATED_SQL_MARKER.length()) : sql;
        return text.isEmpty() ? "" : text.substring(0, text.length() / 2) + TRUNCATED_SQL_MARKER;
    }

    private static int length(String text) {
        if (text == null) {
            return 0;
        }
        return text.endsWith(TRUNCATED_SQL_MARKER) ? text.length() - TRUNCATED_SQL_MARKER.length() : text.length();
    }

    private long sizeOf(JsonNode node) throws JsonProcessingException {
        return objectMapper.writeValueAsBytes(node).length;
    }

    private long maxReplyBytes() {
        long maxPayload = natsConnection.getMaxPayload();
        if (maxPayload <= 0) {
            maxPayload = DEFAULT_MAX_PAYLOAD_BYTES;
        }
        return maxPayload - RESERVED_BYTES;
    }
}
