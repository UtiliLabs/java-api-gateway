package io.utililabs.jag.transaction.journal;

import static java.util.Objects.requireNonNull;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.NodeReadiness;
import io.utililabs.jag.configuration.PostgresInstallation;
import org.apache.activemq.artemis.core.server.embedded.EmbeddedActiveMQ;

import io.utililabs.jag.transaction.DispatchLedger;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import static org.junit.jupiter.api.Assertions.*;

/** PostgreSQL 실행 역할로 거래·시도·집계의 동시 확정과 재전달을 확인한다. */
class JournalStoreTest {
    /** 기존 저널의 부가 속성은 복원 대상에서 제외하고 다음 기록에는 식별값만 남긴다. */
    @Test
    void journalKeepsOnlyFlowValue() {
        var json=tools.jackson.databind.json.JsonMapper.shared();
        var flow=requireNonNull(json.readValue("""
                {"value":"EXT-23","source":"SRC_HEADER"}
                """,io.utililabs.jag.transaction.FlowId.class));
        assertEquals("EXT-23",flow.value());
        var retained=flow.inherited();
        assertEquals(retained,io.utililabs.jag.transaction.FlowId.start(retained,null,"unused"));
        assertTrue(retained.retained());
        assertEquals(json.readTree("""
                {"value":"EXT-23"}
                """),json.readTree(json.writeValueAsBytes(retained)));
    }

    @Test
    void redeliveryAndMissingDispatch() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(true, true, () -> {});
            var db = pg.owner();
            var node = UUID.randomUUID();
            var boot = UUID.randomUUID();
            db.sql("""
                    INSERT INTO node_instance(node_id, node_name, environment, software_version, boot_id, state,
                                              applied_snapshot_id, applied_generation, service_port, lease_until)
                    SELECT :node, 'test1', environment, 'it', :boot, 'STARTING', snapshot_id, generation, 8443,
                           clock_timestamp() + interval '5 minutes' FROM active_release WHERE environment='TEST'
                    """).param("node", node).param("boot", boot).update();
            var active = db.sql("SELECT snapshot_id, generation FROM active_release WHERE environment='TEST'")
                    .query().singleRow();
            var item = db.sql("SELECT object_id, version_id FROM config_version LIMIT 1").query().singleRow();
            var object = (UUID) item.get("object_id");
            var version = (UUID) item.get("version_id");
            var snapshot = (UUID) active.get("snapshot_id");
            var generation = ((Number) requireNonNull(active.get("generation"))).longValue();
            var route = new DispatchLedger.Route(object, version, "API", "적재 시험", "GENERAL",
                    object, "SRC", "IN", object, "TGT", "OUT", version);
            var now = Instant.now();
            var receipt = new DispatchLedger.Receipt(UUID.randomUUID(), "20261213002955123-JAG-01-00001",
                    now, "GET", "TEST", snapshot, generation, route)
                    .withFlow(new io.utililabs.jag.transaction.FlowId("G".repeat(100)),
                            new io.utililabs.jag.transaction.TraceInfo("E".repeat(100),"한".repeat(100),null,null,null,null));
            var other = new DispatchLedger.Receipt(UUID.randomUUID(), "it2", now, "GET", "TEST", snapshot, generation, null);
            var attempt = new DispatchLedger.Attempt(UUID.randomUUID(), 1, UUID.randomUUID(), now);
            var start = new JournalRecord(1, node, "test1", boot, 1, JournalRecord.Kind.CONFIRM, receipt, attempt, null);
            var end = new JournalRecord(1, node, "test1", boot, 2, JournalRecord.Kind.SETTLE, receipt, attempt,
                    new DispatchLedger.Result(DispatchLedger.State.SUCCESS, 200, 200, null, now, null, null, 0, 12));
            var delivery = new JournalRecord(1, node, "test1", boot, 4, JournalRecord.Kind.DELIVERED, receipt, attempt,
                    new DispatchLedger.Result(DispatchLedger.State.SUCCESS, 200, 200, null, now, now.plusMillis(37), 37L, 0, 12));
            var denied = new JournalRecord(1, node, "test1", boot, 3, JournalRecord.Kind.REJECT, other, null,
                    new DispatchLedger.Result(DispatchLedger.State.REJECTED, null, 404, "ROUTE_NOT_FOUND", now, null, null, 0, 0));
            var template = new NamedParameterJdbcTemplate(requireNonNull(pg.installationSource()));
            var store = new JournalStore(template, pg.transactions(), true);
            var failure = assertThrows(RuntimeException.class, () -> pg.runtime(_ -> store.load(List.of(denied, end))));
            assertEquals("MissingDispatch", failure.getClass().getSimpleName());
            assertEquals(0, db.sql("SELECT count(*) FROM transaction_trace").query(Integer.class).single());
            pg.runtime(_ -> store.load(List.of(end, start)));
            pg.runtime(_ -> store.load(List.of(delivery, start, end)));
            pg.runtime(_ -> store.load(List.of(delivery)));
            assertEquals(1,db.sql("SELECT count(*) FROM transaction_trace WHERE length(tid)=30 AND length(eid)=100"
                    +" AND length(gid)=100 AND length(info1)=100").query(Integer.class).single());
            assertEquals(2L, db.sql("SELECT result_record_seq FROM transaction_trace").query(Long.class).single());
            assertEquals(4L, db.sql("SELECT response_record_seq FROM transaction_trace").query(Long.class).single());
            for (var row : List.of(end, delivery)) {
                var changedSeq = new JournalRecord(1, node, "test1", boot, 7, row.kind(), receipt, attempt, row.result());
                assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                        () -> pg.runtime(_ -> store.load(List.of(changedSeq))));
            }
            var conflicting = new JournalRecord(1, node, "test1", boot, 1, JournalRecord.Kind.CONFIRM, receipt,
                    new DispatchLedger.Attempt(UUID.randomUUID(), 1, UUID.randomUUID(), now), null);
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> pg.runtime(_ -> store.load(List.of(conflicting))));
            var altered = new JournalRecord(1, node, "test1", boot, 4, JournalRecord.Kind.DELIVERED, receipt, attempt,
                    new DispatchLedger.Result(DispatchLedger.State.SUCCESS, 200, 200, null, now, now.plusMillis(57), 57L, 0, 12));
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> pg.runtime(_ -> store.load(List.of(altered))));
            assertEquals(37, db.sql("SELECT sum(lat_sum_ms) FROM api_usage_hourly").query(Integer.class).single());
            assertEquals(12, db.sql("SELECT sum(res_bytes) FROM api_usage_hourly").query(Integer.class).single());
            assertEquals(37, db.sql("SELECT elapsed_ms FROM transaction_trace").query(Integer.class).single());
            var collision = new JournalRecord(1, node, "test1", boot, 1, denied.kind(), other, null, denied.result());
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> pg.runtime(_ -> store.load(List.of(collision))));
            var scan = new JournalSequenceScan(template);
            var scanOwner = new NodeIdentity(node, "test1", UUID.randomUUID(), 1);
            pg.runtime(_ -> assertEquals(1, scan.read(scanOwner).missing()));
            pg.runtime(_ -> new JournalStore(template, pg.transactions(), false).load(List.of(denied)));
            pg.runtime(_ -> store.load(List.of(denied)));
            pg.runtime(_ -> assertEquals(0, scan.read(scanOwner).missing()));
            pg.runtime(_ -> assertEquals(0, db.sql("SELECT count(*) FROM journal_gap").query(Integer.class).single()));
            assertEquals(2, db.sql("SELECT count(*) FROM transaction_trace WHERE result_loaded_at IS NOT NULL")
                    .query(Integer.class).single());
            assertEquals(1, db.sql("SELECT count(*) FROM transaction_attempt").query(Integer.class).single());
            assertEquals(1, db.sql("SELECT sum(cnt) FROM api_usage_hourly").query(Integer.class).single());

            var interrupted = new DispatchLedger.Receipt(UUID.randomUUID(), "it3", now, "GET", "TEST",
                    snapshot, generation, route);
            var inFlight = new JournalRecord(1, node, "test1", boot, 5, JournalRecord.Kind.CONFIRM, interrupted,
                    new DispatchLedger.Attempt(UUID.randomUUID(), 1, UUID.randomUUID(), now), null);
            pg.runtime(_ -> store.load(List.of(inFlight)));
            var recovery = new JournalRecovery(new EmbeddedActiveMQ(), new LocalNode(), new NodeReadiness(),
                    template, pg.transactions());
            var first = new NodeIdentity(node, "test1", boot, 0);
            pg.runtime(_ -> assertEquals(0, recovery.quarantine(first)));
            var owner = new NodeIdentity(node, "test1", UUID.randomUUID(), 1);
            db.sql("UPDATE node_instance SET boot_id=:boot, boot_generation=1 WHERE node_id=:node")
                    .param("boot", owner.boot()).param("node", node).update();
            assertThrows(IllegalStateException.class, () -> pg.runtime(_ -> recovery.quarantine(first)));
            pg.runtime(_ -> assertEquals(1, recovery.quarantine(owner)));
            pg.runtime(_ -> assertEquals(0, recovery.quarantine(owner)));
            assertEquals("UNKNOWN", db.sql("""
                    SELECT state FROM transaction_trace WHERE tx_id=:id AND response_completed_at IS NULL
                      AND final_status IS NULL AND elapsed_ms IS NULL
                    """).param("id", interrupted.txId()).query(String.class).single());
            // 격리 복원은 같은 송신의 원본만 받아들이며 중복 복원 통계는 한 번만 쌓인다.
            var late = new JournalRecord(1, node, "test1", boot, 6, JournalRecord.Kind.SETTLE, interrupted,
                    inFlight.attempt(), end.result());
            var wrong = new JournalRecord(1, node, "test1", boot, 6, JournalRecord.Kind.REJECT, interrupted,
                    null, denied.result());
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> pg.runtime(_ -> store.load(List.of(wrong))));
            pg.runtime(_ -> store.load(List.of(late)));
            pg.runtime(_ -> store.load(List.of(late)));
            assertEquals(2, db.sql("SELECT sum(cnt) FROM api_usage_hourly").query(Integer.class).single());
            assertEquals(1, db.sql("""
                    SELECT count(*) FROM transaction_trace t JOIN transaction_attempt a USING(tx_id)
                     WHERE t.tx_id=:id AND t.result_record_seq=6 AND t.state='SUCCESS' AND a.outcome='SUCCESS'
                       AND t.result_loaded_at IS NOT NULL AND t.response_completed_at IS NULL
                    """).param("id", interrupted.txId()).query(Integer.class).single());
            verifyConfirmedGap(pg, node, boot, owner, scan);
            assertEquals("SUCCESS", db.sql("SELECT state FROM transaction_trace WHERE tx_id=:id")
                    .param("id", receipt.txId()).query(String.class).single());
        }
    }

    private static void verifyConfirmedGap(PostgresInstallation pg, UUID node, UUID boot,
                                           NodeIdentity owner, JournalSequenceScan scan) {
        var confirmation = new io.utililabs.jag.transaction.JournalGapConfirmation(pg.installationSource());
        var gap = new io.utililabs.jag.transaction.JournalGapConfirmation.Range(boot, 7, 10, "CORRUPTED");
        assertThrows(RuntimeException.class, () -> pg.runtime(_ ->
                confirmation.confirm("TEST", "test1", gap, "담당자", "임대 중인 노드")));
        pg.owner().sql("UPDATE node_instance SET lease_until=NULL, heartbeat_at=NULL WHERE node_id=:node")
                .param("node", node).update();
        var conflict = new io.utililabs.jag.transaction.JournalGapConfirmation.Range(boot, 6, 8, "STORAGE_LOST");
        assertThrows(RuntimeException.class, () -> pg.runtime(_ ->
                confirmation.confirm("TEST", "test1", conflict, "담당자", "원본 결과가 있는 구간")));
        pg.runtime(_ -> confirmation.confirm("TEST", "test1", gap, "담당자", "격리 복원 완료"));
        assertThrows(RuntimeException.class, () -> pg.runtime(_ ->
                confirmation.confirm("TEST", "test1", gap, "담당자", "중복 구간")));
        pg.runtime(_ -> assertEquals(0, scan.read(owner).missing()));
        assertEquals(1, pg.owner().sql("SELECT count(*) FROM journal_gap").query(Integer.class).single());
    }
}
