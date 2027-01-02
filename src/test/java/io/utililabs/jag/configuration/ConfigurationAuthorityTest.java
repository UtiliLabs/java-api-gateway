package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.catalog.CatalogContributor;
import io.utililabs.jag.configuration.catalog.MessageContributor;
import io.utililabs.jag.configuration.catalog.MessageDocument;
import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.snapshot.SnapshotCompiler;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.SQLException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;

import static io.utililabs.jag.configuration.catalog.CatalogContributor.MESSAGES;
import static org.junit.jupiter.api.Assertions.*;

/** 실제 실행 계정으로 묶음 저장 취소·변경 번호 충돌·대상 없는 저장과 재적용을 확인한다. */
class ConfigurationAuthorityTest {
    private static @NonNull MessageDocument message(String text) {
        return new MessageDocument("점검 안내", text, true, false, List.of());
    }

    @Test
    void atomicRevisionAndRetryWithoutTarget() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var db = pg.owner();
            var actor = new ManagementActor(db.sql("SELECT user_id FROM admin_user").query(UUID.class).single(),
                    "admin", UUID.randomUUID(), "TEST", Set.of("common-messages:view","common-messages:edit","common-messages:sync"), UUID.randomUUID().toString());
            var codec = new DocumentCodec(List.of(CatalogContributor.CODES, MESSAGES));
            var reader = new ReleaseReader(db, codec);
            var releases = new ReleaseStore(db);
            var active = releases.active("TEST");
            var authority = new ConfigurationAuthority(new RevisionStore(db, codec), releases, reader,
                    new SnapshotCompiler(List.<SnapshotContributor<?>>of(new CatalogContributor(List.of()), new MessageContributor())),
                    () -> ConfigurationSnapshot.EMPTY, new ActivationCoordinator(db, pg.transactions(), releases));
            String key = "CUSTOM.CHECK";
            var first = ConfigurationChange.create(MESSAGES, key, message("점검 중입니다."));
            assertThrows(IllegalStateException.class, () -> authority.apply(actor, null, List.of(first)));
            assertThrows(SafeFailure.class, () -> pg.runtime(_ -> authority.apply(actor, null, List.of(first, first))));
            pg.runtime(_ -> {
                var preview = authority.validate(actor, first);
                assertTrue(reader.latest("TEST", MESSAGES, key).isEmpty());
                assertEquals(active.generation(),preview.generation());
                authority.requireValidated(actor,first,preview);
                var modified = ConfigurationChange.create(MESSAGES,key,message("다른 내용"));
                assertThrows(SafeFailure.class, () -> authority.requireValidated(actor,modified,preview));
                var stale = new ConfigurationAuthority.Validation(preview.digest(),preview.generation()+1);
                assertThrows(SafeFailure.class, () -> authority.requireValidated(actor,first,stale));
            });
            var invalid = ConfigurationChange.create(MESSAGES, "CUSTOM.INVALID", message("<html>"));
            assertThrows(SafeFailure.class, () -> pg.runtime(_ -> authority.apply(actor, null, List.of(first, invalid))));
            assertTrue(reader.latest("TEST", MESSAGES, key).isEmpty());
            pg.runtime(sql -> {
                var receipt = authority.apply(actor, null, List.of(first));
                assertTrue(receipt.changed());
                // 적용 노드가 없어도 저장 시 자동 결정한 사실과 배포 작업 번호는 남아야 한다.
                assertEquals(1, sql.sql("""
                        SELECT count(*) FROM approval_request WHERE environment='TEST' AND kind='CONFIG'
                           AND approver IS NULL AND status='APPROVED' AND requested_payload->>'decisionBy'='SYSTEM'
                           AND requested_payload->>'deploymentId'=:job AND target_ref=:code
                        """).param("job", receipt.deployment().toString()).param("code", key).query(Integer.class).single());
                assertEquals("FAILED", sql.sql("SELECT state FROM operation_job WHERE job_id = :id")
                        .param("id", receipt.deployment()).query(String.class).single());
            });
            // SQL이 실제로 거절되는지 본다. 거절된 트랜잭션은 다른 검증과 분리한다.
            assertThrows(DataAccessException.class, () -> pg.runtime(sql ->
                    sql.sql("UPDATE config_version SET document = document WHERE false").update()));
            assertThrows(DataAccessException.class, () -> pg.runtime(sql ->
                    sql.sql("DELETE FROM config_reference WHERE false").update()));
            var saved = reader.latest("TEST", MESSAGES, key).orElseThrow();
            assertEquals(1L, saved.revision());
            var retry = ConfigurationChange.edit(MESSAGES, key, 1, first.requiredDocument());
            pg.runtime(_ -> authority.apply(actor, null, List.of(retry)));
            assertEquals(saved.version(), reader.latest("TEST", MESSAGES, key).orElseThrow().version());
            var edit = ConfigurationChange.edit(MESSAGES, key, 1, message("점검을 마쳤습니다."));
            pg.runtime(_ -> authority.apply(actor, null, List.of(edit)));
            assertThrows(SafeFailure.class, () -> pg.runtime(_ -> authority.apply(actor, null, List.of(retry))));
            assertEquals(2L, reader.latest("TEST", MESSAGES, key).orElseThrow().revision());
            assertEquals(active, releases.active("TEST"));
        }
    }
}
