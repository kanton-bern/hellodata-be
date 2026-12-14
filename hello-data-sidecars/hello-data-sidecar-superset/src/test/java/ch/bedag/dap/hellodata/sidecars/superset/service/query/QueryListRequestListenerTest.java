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
package ch.bedag.dap.hellodata.sidecars.superset.service.query;

import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.query.response.superset.SupersetQuery;
import ch.bedag.dap.hellodata.commons.sidecars.resources.v1.query.response.superset.SupersetQueryResponse;
import ch.bedag.dap.hellodata.sidecars.superset.client.SupersetClient;
import ch.bedag.dap.hellodata.sidecars.superset.service.client.SupersetClientProvider;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import io.nats.client.Connection;
import io.nats.client.Dispatcher;
import io.nats.client.Message;
import io.nats.client.MessageHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class QueryListRequestListenerTest {

    private final Connection natsConnection = mock(Connection.class);
    private final SupersetClientProvider supersetClientProvider = mock(SupersetClientProvider.class);
    private final SupersetClient supersetClient = mock(SupersetClient.class);
    private final ObjectMapper objectMapper = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    private MessageHandler messageHandler;

    @BeforeEach
    void setUp() {
        when(natsConnection.createDispatcher(any(MessageHandler.class))).thenReturn(mock(Dispatcher.class));
        when(supersetClientProvider.getSupersetClientInstance()).thenReturn(supersetClient);

        new QueryListRequestListener(natsConnection, supersetClientProvider, objectMapper).listenForRequests();

        ArgumentCaptor<MessageHandler> messageHandlerCaptor = ArgumentCaptor.forClass(MessageHandler.class);
        verify(natsConnection).createDispatcher(messageHandlerCaptor.capture());
        messageHandler = messageHandlerCaptor.getValue();
    }

    @Test
    void requestsQueriesOldestFirst() throws Exception {
        SupersetQueryResponse response = new SupersetQueryResponse();
        response.setResult(List.of());
        when(supersetClient.queriesFiltered(any(), anyInt(), anyInt(), anyString(), anyString())).thenReturn(response);

        messageHandler.onMessage(request("{\"filters\":[],\"page\":3,\"pageSize\":1000}"));

        verify(supersetClient).queriesFiltered(any(), eq(3), eq(1000), eq("changed_on"), eq("asc"));
    }

    @Test
    void sendsWholePageWhenItFitsIntoMaxPayload() throws Exception {
        when(natsConnection.getMaxPayload()).thenReturn(1024L * 1024L);
        returnQueries(queries(10, 100));

        JsonNode reply = sendRequest();

        assertThat(reply.get("result")).hasSize(10);
        assertThat(reply.get("truncated").asBoolean()).isFalse();
    }

    @Test
    void cutsPageOldestFirstToStayBelowMaxPayload() throws Exception {
        long maxPayload = 1024L * 1024L;
        when(natsConnection.getMaxPayload()).thenReturn(maxPayload);
        // 1000 queries of ~5 KB each are ~5 MB, like the pages that failed on al1-hellodata-gsi
        returnQueries(queries(1000, 5_000));

        byte[] replyBytes = sendRequestRaw();
        JsonNode reply = objectMapper.readTree(replyBytes);

        assertThat((long) replyBytes.length).isLessThanOrEqualTo(maxPayload);
        assertThat(reply.get("truncated").asBoolean()).isTrue();
        assertThat(reply.get("count").asInt()).isEqualTo(1000);
        assertThat(reply.get("result").size()).isBetween(100, 999);
        // a prefix of the oldest first page, so the portal can continue after the newest changed_on it got
        for (int i = 0; i < reply.get("result").size(); i++) {
            assertThat(reply.get("result").get(i).get("id").asInt()).isEqualTo(i + 1);
        }
    }

    @Test
    void shortensSqlOfSingleQueryLargerThanMaxPayload() throws Exception {
        long maxPayload = 64L * 1024L;
        when(natsConnection.getMaxPayload()).thenReturn(maxPayload);
        returnQueries(queries(2, 200_000));

        byte[] replyBytes = sendRequestRaw();
        JsonNode reply = objectMapper.readTree(replyBytes);

        assertThat((long) replyBytes.length).isLessThanOrEqualTo(maxPayload);
        assertThat(reply.get("result")).hasSize(1);
        assertThat(reply.get("truncated").asBoolean()).isTrue();
        assertThat(reply.get("result").get(0).get("sql").asText()).endsWith(QueryListRequestListener.TRUNCATED_SQL_MARKER);
        assertThat(reply.get("result").get(0).get("executed_sql").asText()).endsWith(QueryListRequestListener.TRUNCATED_SQL_MARKER);
    }

    private void returnQueries(List<SupersetQuery> queries) throws Exception {
        SupersetQueryResponse response = new SupersetQueryResponse();
        response.setResult(queries);
        response.setCount(queries.size());
        when(supersetClient.queriesFiltered(any(), anyInt(), anyInt(), anyString(), anyString())).thenReturn(response);
    }

    private JsonNode sendRequest() throws Exception {
        return objectMapper.readTree(sendRequestRaw());
    }

    private byte[] sendRequestRaw() throws Exception {
        messageHandler.onMessage(request("{\"filters\":[],\"page\":0,\"pageSize\":1000}"));
        ArgumentCaptor<byte[]> replyCaptor = ArgumentCaptor.forClass(byte[].class);
        verify(natsConnection).publish(eq("reply-subject"), replyCaptor.capture());
        return replyCaptor.getValue();
    }

    private static List<SupersetQuery> queries(int count, int sqlLength) {
        LocalDateTime start = LocalDateTime.of(2026, 12, 1, 0, 0);
        List<SupersetQuery> queries = new ArrayList<>();
        for (int i = 1; i <= count; i++) {
            SupersetQuery query = new SupersetQuery();
            query.setId(i);
            query.setChangedOn(start.plusSeconds(i));
            query.setStatus("success");
            query.setSql("x".repeat(sqlLength / 2));
            query.setExecutedSql("y".repeat(sqlLength / 2));
            queries.add(query);
        }
        return queries;
    }

    private static Message request(String body) {
        Message message = mock(Message.class);
        when(message.getData()).thenReturn(body.getBytes(StandardCharsets.UTF_8));
        when(message.getReplyTo()).thenReturn("reply-subject");
        return message;
    }
}
