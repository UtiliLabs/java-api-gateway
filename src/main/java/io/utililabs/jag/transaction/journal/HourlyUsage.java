package io.utililabs.jag.transaction.journal;

import org.jspecify.annotations.NonNull;
import static java.util.Objects.requireNonNull;
import io.utililabs.jag.transaction.DispatchLedger.State;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;

/** 최초 결과 적재를 선점한 거래만 시간·노드·경로 단위로 합친다. 재전달 여부를 HTTP 상태로 추측하지 않는다. */
final class HourlyUsage {
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final long[] LIMITS = {10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000};
    private static final String UPSERT = """
            INSERT INTO api_usage_hourly AS m
                (bucket_hour, node_id, api_id, src_adapter_id, src_channel_key, client_id, tgt_adapter_id,
                 tgt_channel_key, trigger_type, outcome, status_code, cnt, fail_cnt, blocked_cnt,
                 lat_sum_ms, lat_max_ms, lat_hist, req_bytes, res_bytes, updated_at)
            VALUES (:hour, :node, :api, :src, :srcKey, :client, :tgt, :tgtKey, 'REQUEST', :outcome, :status,
                    :count, :failed, :blocked, :sum, :maximum, :hist, :received, :sent, clock_timestamp())
            ON CONFLICT (bucket_hour, node_id, api_id, src_adapter_id, src_channel_key, client_id, tgt_adapter_id,
                         tgt_channel_key, trigger_type, outcome, status_code)
            DO UPDATE SET cnt = m.cnt + excluded.cnt, fail_cnt = m.fail_cnt + excluded.fail_cnt,
                blocked_cnt = m.blocked_cnt + excluded.blocked_cnt, lat_sum_ms = m.lat_sum_ms + excluded.lat_sum_ms,
                lat_max_ms = greatest(m.lat_max_ms, excluded.lat_max_ms),
                lat_hist = ARRAY(SELECT m.lat_hist[i] + excluded.lat_hist[i] FROM generate_series(1, 12) AS i ORDER BY i),
                req_bytes = m.req_bytes + excluded.req_bytes, res_bytes = m.res_bytes + excluded.res_bytes,
                updated_at = clock_timestamp()
            """;

    private record Key(Instant hour, String node, String api, String src, String srcKey, String client,
                       String tgt, String tgtKey, State outcome, int status) {
        static Key from(JournalRecord record) {
            var route = record.receipt().route();
            boolean sent = record.attempt() != null;
            return new Key(record.receipt().receivedAt().truncatedTo(ChronoUnit.HOURS), record.nodeName(),
                    route == null ? "" : route.code(), route == null ? "" : route.sourceCode(),
                    route == null ? "" : route.sourceChannel(),
                    java.util.Objects.toString(record.receipt().clientId(), ""), sent && route != null ? route.targetCode() : "",
                    sent && route != null ? route.targetChannel() : "", record.result().state(), record.result().status());
        }
    }

    private final int[] histogram = new int[12];
    private long count;
    private long sum;
    private long maximum;
    private long received;
    private long sent;

    private HourlyUsage() {}

    /** 여러 날짜가 섞인 묶음은 KST 일자를 오름차순으로 잠가 일 마감과의 교착을 피한다. */
    static void add(NamedParameterJdbcTemplate db, List<@NonNull JournalRecord> records) {
        var totals = new HashMap<Key, HourlyUsage>();
        for (var record : records) totals.computeIfAbsent(Key.from(record), _ -> new HourlyUsage()).accept(record);
        totals.keySet().stream().map(key -> key.hour().atZone(KST).toLocalDate()).distinct().sorted().forEach(day ->
                db.query("SELECT pg_advisory_xact_lock_shared(hashtextextended(:day, 0))",
                        requireNonNull(Map.of("day", "jag.usage.day." + day)), (_, _) -> true));
        db.batchUpdate(UPSERT, requireNonNull(totals.entrySet().stream().map(e -> e.getValue().parameters(e.getKey()))
                .toArray(SqlParameterSource[]::new)));
    }

    private void accept(JournalRecord record) {
        var result = record.result();
        if (record.kind() != JournalRecord.Kind.DELIVERED) {
            count++;
            received += result.requestBytes();
            sent += result.responseBytes();
        }
        if (result.elapsedMillis() == null) return;
        long elapsed = result.elapsedMillis();
        sum += elapsed;
        maximum = Math.max(maximum, elapsed);
        int bucket = 0;
        while (bucket < LIMITS.length && elapsed > LIMITS[bucket]) bucket++;
        histogram[bucket]++;
    }

    private SqlParameterSource parameters(Key key) {
        return new MapSqlParameterSource().addValue("hour", Timestamp.from(key.hour())).addValue("node", key.node())
                .addValue("client", key.client()).addValue("api", key.api()).addValue("src", key.src()).addValue("srcKey", key.srcKey())
                .addValue("tgt", key.tgt()).addValue("tgtKey", key.tgtKey()).addValue("outcome", key.outcome().name())
                .addValue("status", key.status()).addValue("count", count)
                .addValue("failed", key.outcome() == State.FAILED ? count : 0)
                .addValue("blocked", key.outcome() == State.REJECTED ? count : 0)
                .addValue("sum", sum).addValue("maximum", maximum).addValue("hist", histogram)
                .addValue("received", received).addValue("sent", sent);
    }
}
