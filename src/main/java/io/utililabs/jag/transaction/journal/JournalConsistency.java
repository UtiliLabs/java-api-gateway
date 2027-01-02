package io.utililabs.jag.transaction.journal;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;

/** 동일한 키의 다른 메시지가 정상 재전달로 사라지지 않도록 충돌한 행만 비교한다. */
final class JournalConsistency {
    private static final String ATTEMPT = """
            SELECT EXISTS (SELECT 1 FROM transaction_attempt
                WHERE node_id=:node AND boot_id=:boot AND record_seq=:seq AND attempt_id=:attempt
                  AND tx_id=:tx AND endpoint_id=:endpoint AND channel_key=:tgtKey
                  AND adapter_version_id=:targetVersion AND attempt_no=:number)
            """;
    // 최초 수신과 다른 구성·경로가 같은 거래 ID로 마감되는 것을 막는다.
    static final String RECEIPT_MATCH = """
                 AND gid IS NOT DISTINCT FROM CAST(:flowId AS varchar)
                 AND gid_source IS NOT DISTINCT FROM CAST(:flowSource AS varchar)
                 AND eid IS NOT DISTINCT FROM CAST(:eid AS varchar)
                 AND info1 IS NOT DISTINCT FROM CAST(:info1 AS varchar)
                 AND info2 IS NOT DISTINCT FROM CAST(:info2 AS varchar)
                 AND info3 IS NOT DISTINCT FROM CAST(:info3 AS varchar)
                 AND info4 IS NOT DISTINCT FROM CAST(:info4 AS varchar)
                 AND info5 IS NOT DISTINCT FROM CAST(:info5 AS varchar)
                 AND (gid_source IS NULL OR tid=:correlation) AND correlation_id=:correlation AND environment=:env AND snapshot_id=:snapshot
                 AND generation=:generation AND received_at=:received AND method=:method
                 AND client_id IS NOT DISTINCT FROM CAST(:client AS uuid)
                 AND api_id IS NOT DISTINCT FROM CAST(:api AS uuid)
                 AND api_version_id IS NOT DISTINCT FROM CAST(:version AS uuid)
                 AND source_id IS NOT DISTINCT FROM CAST(:src AS uuid)
                 AND src_channel_key IS NOT DISTINCT FROM CAST(:srcKey AS varchar)
                 AND adapter_id IS NOT DISTINCT FROM CAST(:tgt AS uuid)
                 AND tgt_channel_key IS NOT DISTINCT FROM CAST(:tgtKey AS varchar)
                 AND api_code IS NOT DISTINCT FROM CAST(:code AS varchar)
                 AND api_name IS NOT DISTINCT FROM CAST(:name AS varchar)
                 AND src_channel_id IS NOT DISTINCT FROM CAST(:srcId AS varchar)
                 AND tgt_channel_id IS NOT DISTINCT FROM CAST(:tgtId AS varchar)
                 AND transfer_type IS NOT DISTINCT FROM CAST(:transfer AS varchar)
            """;
    static final String OUTCOME_MATCH = """
                 AND state=:state AND final_status=:status AND completed_at=:completed
                 AND target_status IS NOT DISTINCT FROM CAST(:targetStatus AS integer)
                 AND error_code IS NOT DISTINCT FROM CAST(:error AS varchar)
                 AND request_bytes=:requestBytes AND response_bytes=:responseBytes
            """;
    private static final String RESULT = """
            SELECT EXISTS (SELECT 1 FROM transaction_trace
                WHERE tx_id=:tx AND node_id=:node AND boot_id=:boot
            """ + RECEIPT_MATCH + OUTCOME_MATCH + """
                 AND CASE WHEN :delivered THEN response_record_seq ELSE result_record_seq END = :seq
                 AND ((CAST(:responded AS timestamptz) IS NULL
                       AND (response_completed_at IS NULL OR response_record_seq IS NOT NULL))
                    OR (response_completed_at=CAST(:responded AS timestamptz) AND elapsed_ms=CAST(:elapsed AS bigint))))
            """;

    static void requireSameResult(NamedParameterJdbcTemplate db, @NonNull SqlParameterSource values) {
        if (!Boolean.TRUE.equals(db.queryForObject(RESULT, values, Boolean.class))) throw conflict();
    }

    private JournalConsistency() {}

    /** 같은 묶음 안에서 먼저 제거되는 중복도 원본 일치 여부를 확인한다. */
    static void check(List<@NonNull JournalRecord> records) {
        var sequence = new HashMap<Sequence, JournalRecord>();
        var byKind = new HashMap<Operation, JournalRecord>();
        var receipts = new HashMap<UUID, JournalRecord>();
        for (var row : records) {
            var key = new Sequence(row.nodeId(), row.bootId(), row.sequence());
            var tx = row.receipt().txId();
            var prior = receipts.putIfAbsent(tx, row);
            if (prior != null && (!prior.nodeId().equals(row.nodeId()) || !prior.bootId().equals(row.bootId())
                    || !prior.receipt().equals(row.receipt()))) throw conflict();
            var operation = new Operation(tx, row.kind(), row.attempt() == null ? 0 : row.attempt().number());
            var same = byKind.putIfAbsent(operation, row);
            var original = sequence.putIfAbsent(key, row);
            if (same != null && !same.equals(row) || original != null && !original.equals(row)) throw conflict();
        }
    }

    /** 기동별로 이번 묶음의 순번만 세 색인으로 대조한다. 종류가 달라도 순번을 재사용할 수 없다. */
    static void checkSequences(NamedParameterJdbcTemplate db, List<@NonNull JournalRecord> records) {
        var groups = new HashMap<Boot, java.util.Set<Long>>();
        for (var row : records) {
            var boot = new Boot(row.nodeId(), row.bootId());
            groups.computeIfAbsent(boot, _ -> new java.util.HashSet<>()).add(row.sequence());
        }
        groups.forEach((boot, sequences) -> {
            var params = java.util.Map.of("node", boot.node(), "boot", boot.id(), "seqs", sequences);
            var used = db.queryForObject("""
                    SELECT (SELECT count(*) FROM transaction_attempt
                             WHERE node_id=:node AND boot_id=:boot AND record_seq IN (:seqs))
                         + (SELECT count(*) FROM transaction_trace
                             WHERE node_id=:node AND boot_id=:boot AND result_record_seq IN (:seqs))
                         + (SELECT count(*) FROM transaction_trace
                             WHERE node_id=:node AND boot_id=:boot AND response_record_seq IN (:seqs))
                    """, requireNonNull(params), Integer.class);
            if (used == null || used != sequences.size()) throw conflict();
        });
    }

    /** 기존 루트에 다른 회차 또는 다른 거래의 송신 시도가 붙는 것을 차단한다. */
    static void batchRoots(NamedParameterJdbcTemplate db, @NonNull String sql, Collection<MapSqlParameterSource> roots,
                           java.util.Set<UUID> finishing) {
        if (roots.isEmpty()) return;
        var values = requireNonNull(roots.toArray(SqlParameterSource[]::new));
        var counts = db.batchUpdate(sql, values);
        for (int i = 0; i < counts.length; i++) {
            if (counts[i] == 1 || finishing.contains(values[i].getValue("tx"))) continue;
            if (!Boolean.TRUE.equals(db.queryForObject("""
                    SELECT EXISTS (SELECT 1 FROM transaction_trace
                      WHERE tx_id=:tx AND node_id=:node AND boot_id=:boot
                    """ + RECEIPT_MATCH + ")", requireNonNull(values[i]), Boolean.class))) throw conflict();
        }
    }

    /** INSERT 충돌 또는 마감 갱신 0건이면 재전달인지 확인한다. 신규 적재에는 추가 왕복이 없다. */
    static void batch(NamedParameterJdbcTemplate db, @NonNull String sql, Collection<MapSqlParameterSource> rows,
                      boolean confirmation) {
        if (rows.isEmpty()) return;
        var values = requireNonNull(rows.toArray(SqlParameterSource[]::new));
        var counts = db.batchUpdate(sql, values);
        for (int i = 0; i < counts.length; i++) {
            if (counts[i] == 1) continue;
            if (!Boolean.TRUE.equals(db.queryForObject(confirmation ? ATTEMPT : RESULT, requireNonNull(values[i]), Boolean.class))) {
                throw conflict();
            }
        }
    }

    static DataIntegrityViolationException conflict() {
        return new DataIntegrityViolationException("기존 저널 키와 거래 내용이 일치하지 않습니다.");
    }

    private record Boot(UUID node, UUID id) {}
    private record Sequence(UUID node, UUID boot, long sequence) {}
    private record Operation(UUID tx, JournalRecord.Kind kind, int attempt) {}
}
