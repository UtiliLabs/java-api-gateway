package io.utililabs.jag.approval.request;

import io.utililabs.jag.configuration.PostgresInstallation;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 승인 비교 자료에는 등록된 채널 메타데이터만 남기고 다른 보호 문서는 제외한다. */
class ApprovalDocumentsTest {
    @Test
    void protectedChannelShowsReplacementWithoutAddress() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var rows=pg.owner().sql("""
                    WITH o(object_type) AS (VALUES ('ALERT_CHANNEL'),('CLIENT')),
                    b(document,secret_cipher) AS (VALUES (
                        jsonb_build_object('kind','CHANNEL','name','내부','enabled',true,
                            'transport','WEBHOOK','hidden','old.invalid'),decode('ab','hex'))),
                    v(document,secret_cipher) AS (SELECT document || jsonb_build_object('hidden','new.invalid'),
                            decode('cd','hex') FROM b)
                    SELECT
                    """ + ApprovalDocuments.COMPARISON + " FROM o CROSS JOIN b CROSS JOIN v WHERE "
                    + ApprovalDocuments.VISIBLE).query((r,_) -> r.getString("original")+r.getString("candidate")).list();
            assertEquals(1,rows.size());
            var comparison=java.util.Objects.requireNonNull(rows.getFirst());
            assertTrue(comparison.contains("변경"));
            assertTrue(comparison.contains("WEBHOOK"));
            assertFalse(comparison.contains("hidden"));
            assertFalse(comparison.contains(".invalid"));
        }
    }
}
