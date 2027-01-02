package io.utililabs.jag.transaction.journal;

import org.jspecify.annotations.NonNull;
import static java.util.Objects.requireNonNull;
import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.transaction.support.TransactionTemplate;

/** 한 저널 묶음의 거래·시도·최초 집계를 같은 DB 트랜잭션에서 확정한다. JMS 확인은 호출자 책임이다. */
public final class JournalStore {
    private static final String ROOT = """
            INSERT INTO transaction_trace
              (tx_id, correlation_id, tid, id_source, auto_generated, gid, gid_source, eid, info1, info2, info3, info4, info5, environment,
               node_id, boot_id, generation, snapshot_id, trigger_type, client_id, source_id, src_channel_key, src_channel_id,
               adapter_id, tgt_channel_key, tgt_channel_id, api_id, api_version_id, api_code, api_name,
               method, processing_mode, transfer_type, log_mode_at_capture, received_at, state, request_bytes, response_bytes)
            VALUES (:tx, :correlation, :correlation, 'INTERNAL', true, :flowId, :flowSource, :eid, :info1, :info2, :info3, :info4, :info5, :env,
                    :node, :boot, :generation, :snapshot, 'REQUEST', :client, :src, :srcKey, :srcId,
                    :tgt, :tgtKey, :tgtId, :api, :version, :code, :name, :method,
                    'SYNC', :transfer, 'OFF', :received, 'PROCESSING', 0, 0)
            ON CONFLICT (tx_id) DO NOTHING
            """;
    private static final String ATTEMPT = """
            INSERT INTO transaction_attempt
                (attempt_id, tx_id, attempt_no, adapter_version_id, channel_key, endpoint_id, dispatch_state,
                 node_id, boot_id, record_seq)
            VALUES (:attempt, :tx, :number, :targetVersion, :tgtKey, :endpoint, 'CONFIRMED', :node, :boot, :seq)
            ON CONFLICT (node_id, boot_id, record_seq) DO NOTHING
            """;
    private static final String FINISH_ATTEMPT = """
            UPDATE transaction_attempt
               SET target_status = :targetStatus, final_status = :status, completed_at = :completed,
                   outcome = :state, dispatch_state = CASE
                       WHEN :error IN ('NOT_SENT_TIMEOUT', 'NOT_SENT_CONNECT', 'NOT_SENT_ACCESS') THEN 'NOT_SENT'
                       ELSE :state END
             WHERE attempt_id = :attempt AND tx_id = :tx AND node_id = :node AND boot_id = :boot
                   AND endpoint_id = :endpoint AND attempt_no = :number
                   AND adapter_version_id = :targetVersion AND channel_key = :tgtKey
                   AND ((completed_at IS NULL AND dispatch_state='CONFIRMED')
                     OR (dispatch_state='UNKNOWN' AND outcome='UNKNOWN' AND EXISTS (
                         SELECT 1 FROM transaction_trace t
                          WHERE t.tx_id=:tx AND t.node_id=:node AND t.boot_id=:boot
                            AND t.state='UNKNOWN' AND t.error_code='PREVIOUS_BOOT_UNCONFIRMED'
                            AND t.result_loaded_at IS NULL AND t.result_record_seq IS NULL
                            AND t.completed_at=transaction_attempt.completed_at)))
            """;
    private static final String FINISH = """
            UPDATE transaction_trace SET result_record_seq = :seq, state = :state, target_status = :targetStatus, final_status = :status,
                   error_code = :error, completed_at = :completed, response_completed_at = :responded,
                   elapsed_ms = :elapsed, request_bytes = :requestBytes, response_bytes = :responseBytes
             WHERE tx_id = :tx AND node_id = :node AND boot_id = :boot
               AND result_record_seq IS NULL AND result_loaded_at IS NULL
               AND (completed_at IS NULL OR (:hasAttempt AND state='UNKNOWN'
                    AND error_code='PREVIOUS_BOOT_UNCONFIRMED' AND response_record_seq IS NULL))
            """ + JournalConsistency.RECEIPT_MATCH;
    private final NamedParameterJdbcTemplate db;
    private final TransactionTemplate transaction;
    private final boolean statistics;

    /** 전용 트랜잭션의 잠금과 쿼리 대기를 제한한다. 관리 트랜잭션의 제한 시간은 변경하지 않는다. */
    public JournalStore(NamedParameterJdbcTemplate db, TransactionTemplate template, boolean statistics) {
        this.db = db;
        this.transaction = new TransactionTemplate(java.util.Objects.requireNonNull(template.getTransactionManager()));
        this.transaction.setTimeout(10);
        this.statistics = statistics;
    }

    /** 연결 장애 시 소비를 재개하기 전에 실제 적재 연결이 살아 있는지 확인한다. */
    boolean reachable() {
        try {
            return Boolean.TRUE.equals(transaction.execute(_ ->
                    db.getJdbcTemplate().queryForObject("SELECT true", Boolean.class)));
        } catch (RuntimeException unavailable) {
            return false;
        }
    }

    /** 재전달 순서와 관계없이 같은 묶음의 송신 시도를 결과보다 먼저 저장한다. */
    public void load(List<@NonNull JournalRecord> records) {
        JournalConsistency.check(records);
        transaction.executeWithoutResult(_ -> {
            var roots = new LinkedHashMap<UUID, MapSqlParameterSource>();
            var results = new LinkedHashMap<UUID, JournalRecord>();
            var deliveries = new LinkedHashMap<UUID, JournalRecord>();
            var attempts = new java.util.ArrayList<MapSqlParameterSource>();
            var finished = new java.util.ArrayList<MapSqlParameterSource>();
            var completed = new java.util.ArrayList<MapSqlParameterSource>();
            for (var record : records) {
                var row = parameters(record);
                var id = record.receipt().txId();
                if (record.kind() == JournalRecord.Kind.DELIVERED) {
                    deliveries.putIfAbsent(id, record);
                    continue;
                }
                roots.putIfAbsent(id, row);
                if (record.kind() == JournalRecord.Kind.CONFIRM) attempts.add(row);
                else if (results.putIfAbsent(id, record) == null) {
                    completed.add(row);
                    if (record.attempt() != null) finished.add(row);
                }
            }
            // 결과를 가진 거래는 FINISH가 동일한 수신 정보를 검사한다. 송신만 도착한 경우에만 추가 검사가 필요하다.
            JournalConsistency.batchRoots(db, ROOT, roots.values(), results.keySet());
            JournalConsistency.batch(db, ATTEMPT, attempts, true);
            // 선행 기록이 아직 도착하지 않은 거래는 재전달 대상이다. 없는 시도를 임의로 만들지 않는다.
            if (!finished.isEmpty()) {
                var ids = results.values().stream().filter(r -> r.attempt() != null).map(r -> r.attempt().id()).toList();
                var existing = db.queryForList("SELECT attempt_id, tx_id, node_id, boot_id, endpoint_id, adapter_version_id, "
                                + "channel_key, attempt_no FROM transaction_attempt WHERE attempt_id IN (:ids)",
                        requireNonNull(java.util.Map.of("ids", ids)));
                for (var row : existing) {
                    var record = results.get(row.get("tx_id"));
                    if (record == null || record.attempt() == null || !record.attempt().id().equals(row.get("attempt_id"))
                            || !record.nodeId().equals(row.get("node_id")) || !record.bootId().equals(row.get("boot_id"))
                            || !record.receipt().route().targetVersion().equals(row.get("adapter_version_id"))
                            || !record.receipt().route().targetChannel().equals(row.get("channel_key"))
                            || record.attempt().number() != ((Number) java.util.Objects.requireNonNull(row.get("attempt_no"))).intValue()
                            || !record.attempt().endpoint().equals(row.get("endpoint_id"))) {
                        throw JournalConsistency.conflict();
                    }
                }
                if (existing.size() != ids.size()) throw new MissingDispatch();
                // 장애 복구가 임시로 닫은 시도만 원본으로 확정한다. 거래 마감과 함께 실패하면 전부 롤백한다.
                var rows = finished.toArray(SqlParameterSource[]::new);
                var counts = db.batchUpdate(FINISH_ATTEMPT, requireNonNull(rows));
                for (int i = 0; i < counts.length; i++) {
                    if (counts[i] != 1) JournalConsistency.requireSameResult(db, requireNonNull(rows[i]));
                }
            }
            JournalConsistency.batch(db, FINISH, completed, false);
            var metrics = new java.util.ArrayList<@NonNull JournalRecord>();
            if (!results.isEmpty()) {
                var claimed = db.queryForList("""
                        UPDATE transaction_trace SET result_loaded_at = clock_timestamp()
                         WHERE tx_id IN (:ids) AND result_loaded_at IS NULL AND completed_at IS NOT NULL
                        RETURNING tx_id
                        """, requireNonNull(java.util.Map.of("ids", results.keySet())), UUID.class);
                if (statistics) claimed.forEach(id -> metrics.add(requireNonNull(results.get(id))));
            }
            if (!deliveries.isEmpty()) addDeliveries(deliveries, metrics);
            JournalConsistency.checkSequences(db, records);
            if (!metrics.isEmpty()) HourlyUsage.add(db, metrics);
        });
    }

    /** 응답이 먼저 도착하면 최종 결과를 기다린다. 최초 완료만 통계에 더하고 결과·거래 건수는 건드리지 않는다. */
    private void addDeliveries(java.util.Map<UUID, JournalRecord> deliveries, List<@NonNull JournalRecord> metrics) {
        var loaded = db.queryForList("""
                SELECT tx_id FROM transaction_trace
                 WHERE tx_id IN (:ids) AND result_loaded_at IS NOT NULL
                """, requireNonNull(java.util.Map.of("ids", deliveries.keySet())), UUID.class);
        if (loaded.size() != deliveries.size()) throw new MissingDispatch();
        var values = deliveries.values().stream().map(JournalStore::parameters).toArray(SqlParameterSource[]::new);
        var updated = db.batchUpdate("""
                UPDATE transaction_trace SET response_record_seq = :seq, response_completed_at = :responded, elapsed_ms = :elapsed
                 WHERE tx_id = :tx AND node_id = :node AND boot_id = :boot AND response_completed_at IS NULL
                """ + JournalConsistency.RECEIPT_MATCH + JournalConsistency.OUTCOME_MATCH, requireNonNull(values));
        int index = 0;
        for (var record : deliveries.values()) {
            int changed = updated[index++];
            if (changed < 0) throw new IllegalStateException("응답 완료 갱신 건수를 확인할 수 없습니다.");
            if (changed == 0) JournalConsistency.requireSameResult(db, requireNonNull(values[index - 1]));
            if (statistics && changed == 1) metrics.add(requireNonNull(record));
        }
    }

    private static MapSqlParameterSource parameters(JournalRecord record) {
        var receipt = record.receipt();
        var route = receipt.route();
        var row = new MapSqlParameterSource().addValue("tx", receipt.txId()).addValue("correlation", receipt.correlation())
                .addValue("flowId", receipt.flow()==null ? null : receipt.flow().value())
                .addValue("flowSource", receipt.flow()==null ? null : receipt.flow().source().name())
                .addValue("eid", receipt.info()==null ? null : receipt.info().eid())
                .addValue("info1", receipt.info()==null ? null : receipt.info().info1())
                .addValue("info2", receipt.info()==null ? null : receipt.info().info2())
                .addValue("info3", receipt.info()==null ? null : receipt.info().info3())
                .addValue("info4", receipt.info()==null ? null : receipt.info().info4())
                .addValue("info5", receipt.info()==null ? null : receipt.info().info5())
                .addValue("client", receipt.clientId())
                .addValue("env", receipt.environment()).addValue("node", record.nodeId()).addValue("boot", record.bootId())
                .addValue("delivered", record.kind() == JournalRecord.Kind.DELIVERED)
                .addValue("seq", record.sequence()).addValue("snapshot", receipt.snapshot()).addValue("generation", receipt.generation())
                .addValue("received", Timestamp.from(receipt.receivedAt())).addValue("method", receipt.method())
                .addValue("api", route == null ? null : route.api()).addValue("version", route == null ? null : route.version())
                .addValue("code", route == null ? null : route.code()).addValue("name", route == null ? null : route.name())
                .addValue("src", route == null ? null : route.source()).addValue("srcKey", route == null ? null : route.sourceChannel())
                .addValue("srcId", route == null ? null : route.sourceCode() + "-" + route.sourceChannel())
                .addValue("tgt", route == null ? null : route.target()).addValue("tgtKey", route == null ? null : route.targetChannel())
                .addValue("tgtId", route == null ? null : route.targetCode() + "-" + route.targetChannel())
                .addValue("transfer", route == null ? null : route.transfer());
        var attempt = record.attempt();
        row.addValue("hasAttempt", attempt != null);
        if (attempt != null) {
            if (route == null) throw new IllegalArgumentException("송신 저널에 거래 경로가 없습니다.");
            row.addValue("attempt", attempt.id()).addValue("number", attempt.number())
                    .addValue("targetVersion", route.targetVersion()).addValue("endpoint", attempt.endpoint());
        }
        var result = record.result();
        if (result != null) {
            row.addValue("state", result.state().name()).addValue("targetStatus", result.targetStatus())
                    .addValue("status", result.status()).addValue("completed", Timestamp.from(result.completedAt()))
                    .addValue("responded", result.responseCompletedAt() == null ? null : Timestamp.from(result.responseCompletedAt()))
                    .addValue("elapsed", result.elapsedMillis()).addValue("error", result.error())
                    .addValue("requestBytes", result.requestBytes()).addValue("responseBytes", result.responseBytes());
        }
        return row;
    }

    /** 지연 재전달 중인 송신 확정 메시지를 기다려야 한다. 영구 오류로 분류하지 않는다. */
    static final class MissingDispatch extends RuntimeException {
        @java.io.Serial private static final long serialVersionUID = 1L;
    }
}
