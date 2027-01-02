package io.utililabs.jag.bootstrap.setup;

import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.PostgresInstallation;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 전용 시험 DB에만 설치하고 일반 설정 이력·참조·미적용 상태를 대조한다. */
class TrialHttpPlanTest {
    @Test
    void installsOnlyDrafts() throws SQLException {
        var plan = TrialHttpPlan.read();
        try (var pg = new PostgresInstallation()) {
            pg.install(true, true, () -> {
                pg.installer().markTrial();
                plan.install(pg.installationSource(), DeploymentEnvironment.TEST);
            });
            var db = pg.owner();
            assertEquals(69, db.sql("""
                    SELECT count(*) FROM config_object WHERE object_type IN ('ADAPTER','TRADE')
                     AND state='DRAFT' AND current_version_id IS NULL
                    """).query(Integer.class).single());
            assertEquals(40, db.sql("""
                    SELECT sum(jsonb_array_length(document->'channels')) FROM config_version
                     WHERE kind='ADAPTER' AND state='DRAFT'
                    """).query(Integer.class).single());
            assertEquals(61, db.sql("""
                    SELECT count(*) FROM config_reference r JOIN config_version v ON v.version_id=r.from_version_id
                     WHERE v.kind='TRADE' AND v.state='DRAFT' AND r.detail_key IS NOT NULL
                    """).query(Integer.class).single());
            assertThrows(IllegalStateException.class, () -> pg.transactions().executeWithoutResult(status ->
                    plan.install(pg.installationSource(), DeploymentEnvironment.PROD)));
        }
    }
}
