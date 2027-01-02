package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.PostgresInstallation;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;

import static org.junit.jupiter.api.Assertions.*;

/** 기동과 운영 세대가 일치할 때만 노드·메뉴·작업의 확인을 한꺼번에 남기는지 실제 DB에서 확인한다. */
class NodeAssignmentsTest {
    @Test
    void discardReplacedOrExpiredDomainReloadBeforePublish() {
        var release=UUID.randomUUID();
        var job=UUID.randomUUID();
        var current=assignment(release,job,"adapters",false);
        assertTrue(current.stillAssigned(assignment(release,job,"adapters",false)));
        assertFalse(current.stillAssigned(assignment(release,UUID.randomUUID(),"adapters",false)));
        assertFalse(current.stillAssigned(assignment(release,job,"messages",false)));
        assertFalse(current.stillAssigned(assignment(release,job,"adapters",true)));
        assertNull(assignment(release,job,"instances",false).domain());
    }

    private static NodeAssignments.Assignment assignment(UUID release,UUID job,String menu,boolean expired) {
        return new NodeAssignments.Assignment(release,1,0,job,release,NodeResult.RUNNING,expired,
                true,true,true,!expired,menu);
    }

    @Test
    void rejectStaleBootAndRecoverIncompleteConfirmation() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var db = pg.owner();
            var node = new NodeIdentity(UUID.randomUUID(), "JAG-IT", UUID.randomUUID(), 1);
            var ledger = new NodeAssignments(db, "TEST", pg.transactions());
            db.sql("""
                    INSERT INTO node_instance (node_id, node_name, environment, software_version, boot_id, state)
                    VALUES (:node, 'JAG-IT', 'TEST', 'it', :boot, 'STARTING')
                    """).param("node", node.id()).param("boot", node.boot()).update();
            var initial = ledger.read(node);
            assertTrue(initial.owner());
            assertFalse(initial.confirmed());
            UUID release = initial.release();
            long generation = initial.generation();
            String digest = db.sql("SELECT encode(manifest_hash, 'hex') FROM release_snapshot WHERE snapshot_id = :id")
                    .param("id", release).query(String.class).single();
            var menus = List.of("common-codes", "messages");
            assertFalse(initial.live());
            assertFalse(ledger.applied(node,release,generation,digest,menus));
            db.sql("UPDATE node_instance SET lease_until=clock_timestamp()+interval '1 minute' WHERE node_id=:node")
                    .param("node",node.id()).update();
            var active = ledger.read(node);
            assertTrue(active.stillAssigned(active));
            assertFalse(active.stillAssigned(initial));
            assertFalse(ledger.applied(node, release, generation + 1, digest, menus));
            assertFalse(ledger.applied(node, release, generation, "00".repeat(32), menus));
            // 두 번째 메뉴 기록만 실패시켜 첫 행과 노드 세대가 함께 취소되는지 본다.
            db.sql("ALTER TABLE node_cache_state ADD CONSTRAINT it_fail CHECK (domain_code <> 'messages')").update();
            assertThrows(DataAccessException.class, () -> ledger.applied(node, release, generation, digest, menus));
            assertFalse(ledger.read(node).confirmed());
            assertEquals(0, db.sql("SELECT count(*) FROM node_cache_state").query(Integer.class).single());
            db.sql("ALTER TABLE node_cache_state DROP CONSTRAINT it_fail").update();
            pg.runtime(_ -> assertTrue(ledger.applied(node, release, generation, digest, menus)));
            assertTrue(ledger.read(node).confirmed());
            assertTrue(ledger.applied(node, release, generation, digest, menus));
            assertEquals(2, db.sql("SELECT count(*) FROM node_cache_state").query(Integer.class).single());
            db.sql("UPDATE node_instance SET boot_id = :other WHERE node_id = :node")
                    .param("other", UUID.randomUUID()).param("node", node.id()).update();
            assertFalse(ledger.read(node).owner());
            assertFalse(active.stillAssigned(ledger.read(node)));
            assertFalse(ledger.applied(node, release, generation, digest, List.of("new-menu")));
            assertEquals(2, db.sql("SELECT count(*) FROM node_cache_state").query(Integer.class).single());
        }
    }
}
