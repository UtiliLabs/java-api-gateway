package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.configuration.catalog.MessageDocument;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.revision.VersionState;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;

import static io.utililabs.jag.configuration.catalog.CatalogContributor.MESSAGES;
import static org.junit.jupiter.api.Assertions.*;

/** 동일 환경의 두 지휘자가 준비·전환 확인을 이어가도 단 한 세대만 진행하는지 확인한다. */
class ActivationCoordinatorTest {
    private static NodeIdentity join(JdbcClient db, String name, boolean gateway) {
        var node = new NodeIdentity(UUID.randomUUID(), name, UUID.randomUUID(), 1);
        db.sql("""
                INSERT INTO node_instance(node_id, node_name, environment, software_version, boot_id, state,
                                          applied_snapshot_id, applied_generation, service_port, lease_until)
                SELECT :node, :name, environment, 'it', :boot, 'STARTING', snapshot_id, generation,
                       CASE WHEN :gateway THEN 8443 END, clock_timestamp() + interval '5 minutes'
                  FROM active_release WHERE environment = 'TEST'
                """).param("node", node.id()).param("name", name).param("boot", node.boot())
                .param("gateway", gateway).update();
        return node;
    }

    @Test
    void latePreparationCannotActivateAndRetryAdvancesOnce() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var db = pg.owner();
            var releases = new ReleaseStore(db);
            var actor = db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var before = releases.active("TEST");
            var gateway = join(db, "EXEC", true);
            var admin = join(db, "CONTROL", false);
            var assignments = new NodeAssignments(db, "TEST", pg.transactions());
            var first = new ActivationCoordinator(db, pg.transactions(), releases);
            var second = new ActivationCoordinator(db, pg.transactions(), releases);
            var store = new RevisionStore(db, new DocumentCodec(List.of(MESSAGES)));
            var plan = pg.transactions().execute(status -> {
                releases.lock("TEST");
                var id = store.register("TEST", MESSAGES.kind(), "CUSTOM.DEPLOY", actor).orElseThrow();
                var item = store.append(MESSAGES, id, "CUSTOM.DEPLOY", 1,
                        new MessageDocument("전환", "점검", true, false, List.of()), null, VersionState.APPROVED, actor);
                // 공통 메시지 자료로 거래 노드가 반드시 필요한 작업의 대상 판정을 분리해 본다.
                var change = new DeploymentPlan.Change(id, item.version(), MESSAGES.kind(), item.code(),
                        item.document().name(), MESSAGES.menu(), true);
                var request = DeploymentPlan.waiting(DeploymentPlan.Cause.SAVE, null, List.of(change));
                first.request("TEST", actor, request, null);
                return request;
            });
            var pending = assignments.read(gateway);
            assertEquals(NodeResult.PENDING, pending.state());
            assertNull(assignments.read(admin).state());
            assignments.prepared(gateway, pending.job());
            db.sql("UPDATE operation_job SET expires_at = clock_timestamp() WHERE job_id = :id")
                    .param("id", pending.job()).update();
            second.advance("TEST");
            assertEquals(before, releases.active("TEST"));
            assertNull(assignments.read(gateway).job());
            pg.runtime(sql -> {
                releases.lock("TEST");
                second.request("TEST", actor, plan, pending.job());
            });
            var retry = assignments.read(gateway);
            assignments.prepared(gateway, retry.job());
            pg.runtime(sql -> first.advance("TEST"));
            second.advance("TEST");
            var active = releases.active("TEST");
            assertEquals(retry.candidate(), active.release());
            assertEquals(before.generation() + 1, active.generation());
            var digest = db.sql("SELECT encode(manifest_hash, 'hex') FROM release_snapshot WHERE snapshot_id = :id")
                    .param("id", active.release()).query(String.class).single();
            assertTrue(assignments.applied(gateway, active.release(), active.generation(), digest, plan.menus()));
            second.advance("TEST");
            first.advance("TEST");
            assertEquals(active, releases.active("TEST"));
            assertEquals("SUCCESS", db.sql("SELECT state FROM operation_job WHERE job_id = :id")
                    .param("id", retry.job()).query(String.class).single());
        }
    }
}
