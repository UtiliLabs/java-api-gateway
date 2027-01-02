package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.catalog.MessageDocument;
import io.utililabs.jag.configuration.revision.*;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static io.utililabs.jag.configuration.catalog.CatalogContributor.MESSAGES;
import static org.junit.jupiter.api.Assertions.*;

/** 복구는 운영 구성만 교체하며 보안 값·독립 후보·이미 할당한 번호를 보존한다. */
class RollbackPlanTest {
    private static @NonNull MessageDocument message(String name) {
        return new MessageDocument(name,"설정",true,false,List.of());
    }

    @Test
    void secretAndSameContentStayOnActiveVersion() {
        var key = UUID.randomUUID();
        var old = new ConfigurationItem<>(key,UUID.randomUUID(),1,MESSAGES,"CUSTOM.TEST",message("전"),null,"01");
        var same = new ConfigurationItem<>(key,UUID.randomUUID(),2,MESSAGES,"CUSTOM.TEST",message("전"),null,"01");
        var protectedItem = new ConfigurationItem<>(key,UUID.randomUUID(),3,MESSAGES,"CUSTOM.TEST",
                message("후"),new byte[]{1},"02");
        for (var current : List.of(same,protectedItem)) {
            var difference = RollbackPlan.between(Map.<UUID,ConfigurationItem<?>>of(key,current),Map.<UUID,ConfigurationItem<?>>of(key,old));
            assertTrue(difference.changes().isEmpty());
            assertSame(current,difference.restored().get(key));
        }
        assertTrue(RollbackPlan.between(Map.<UUID,ConfigurationItem<?>>of(key,old),Map.<UUID,ConfigurationItem<?>>of(key,protectedItem)).changes().isEmpty());
        assertNull(RollbackPlan.between(Map.<UUID,ConfigurationItem<?>>of(key,old),Map.of()).changes().getFirst().version());
    }

    @Test
    void restoredVersionIsEditableAndPreviousReleaseDoesNotBecomePending() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db = pg.owner();
            var releases = new ReleaseStore(db);
            var codec = new DocumentCodec(List.of(MESSAGES));
            var store = new RevisionStore(db,codec);
            var actor = db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            pg.transactions().executeWithoutResult(_ -> {
                var key = store.register("TEST",MESSAGES.kind(),"CUSTOM.BACK",actor).orElseThrow();
                var old = store.append(MESSAGES,key,"CUSTOM.BACK",1,message("전"),null,VersionState.APPROVED,actor);
                var next = store.append(MESSAGES,key,"CUSTOM.BACK",2,message("후"),null,VersionState.APPROVED,actor);
                for (var item : List.of(old,next,old)) {
                    var base = releases.lock("TEST");
                    var changes = List.<ReleaseStore.Change>of(new ReleaseStore.Change(key,item.version(),MESSAGES.menu()));
                    var opened = releases.open("TEST",base.release(),changes);
                    releases.activate("TEST",base,opened.release(),changes);
                }
                var current = store.lock("TEST",MESSAGES.kind(),old.code()).orElseThrow();
                assertEquals(old.version(),current.version());
                var draft = store.append(MESSAGES,key,old.code(),current.revision()+1,message("작성 중"),
                        null,VersionState.DRAFT,actor);
                assertEquals(3,draft.revision());
                assertEquals(draft.version(),store.lock("TEST",MESSAGES.kind(),old.code()).orElseThrow().version());
            });
        }
    }
}
