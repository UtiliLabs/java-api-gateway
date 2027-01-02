package io.utililabs.jag.approval.request;

import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.CandidateAuthority.Candidate;
import io.utililabs.jag.configuration.CandidateAuthority.Decision;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.revision.VersionState;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.SQLException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 실행 DB 권한으로 신청 요약값·본인 즉시 승인·결정 경합·승인 후 미적용 상태를 대조한다. */
class ConfigurationRequestStoreTest {
    @Test
    void approveOwnSealedRequestOnlyOnceWithoutChangingLiveVersion() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var uid = pg.owner().sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var actor = new ManagementActor(uid, "admin", UUID.randomUUID(), "TEST",
                    Set.of("apis:view", "apis:approve"), UUID.randomUUID().toString());
            pg.runtime(db -> {
                var revisions = new RevisionStore(db, new DocumentCodec(List.of(TradeDocument.TYPE)));
                var requests = new ConfigurationRequestStore(db);
                var code = "TRX-ABC-0001";
                var object = revisions.register("TEST", TradeDocument.TYPE.kind(), code, uid).orElseThrow();
                var document = new TradeDocument("승인 점검",true,
                        List.<TradeDocument.ChannelRef>of(new TradeDocument.ChannelRef("ADH-ABC-001","SRC")),
                        new TradeDocument.ChannelRef("ADH-ABC-002","TGT"),"/example",Set.of("GET"),
                        null,TradeDocument.Transfer.GENERAL,1024,1024,1000);
                var version = revisions.append(TradeDocument.TYPE,object,code,1,document,null,VersionState.SUBMITTED,uid);
                var candidate = new Candidate(object,version.version(),1,code,"apis",version.digest(),List.of());
                var submitted = requests.submit(actor,candidate,"점검");
                assertThrows(SafeFailure.class, () -> requests.lock(actor,submitted.id(),"0".repeat(64)));
                var sealed = requests.lock(actor,submitted.id(),submitted.digest());
                assertEquals(submitted,sealed);
                assertEquals("APPROVED",requests.decide(actor,sealed,Decision.APPROVE,"즉시 승인"));
                assertThrows(SafeFailure.class, () -> requests.decide(actor,sealed,Decision.REJECT,"경합"));
                assertEquals("APPROVED",requests.lock(actor,sealed.id(),sealed.digest()).status());
                assertNull(revisions.lock("TEST",TradeDocument.TYPE.kind(),code).orElseThrow().active());
            });
        }
    }
}
