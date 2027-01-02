package io.utililabs.jag.approval.request;

import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.configuration.catalog.MessageDocument;
import io.utililabs.jag.configuration.deployment.*;
import io.utililabs.jag.configuration.revision.*;
import io.utililabs.jag.shared.*;
import java.sql.SQLException;
import java.util.*;
import org.junit.jupiter.api.Test;
import static io.utililabs.jag.configuration.catalog.CatalogContributor.MESSAGES;
import static org.junit.jupiter.api.Assertions.*;

/** 대상 없음으로 미적용된 저장 묶음의 조회·선택·취소 경계를 실제 DB에서 대조한다. */
class PendingDeploymentQueryTest {
    @Test
    void allMembersRequireVisibilityAndSync() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var user=db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var codec=new DocumentCodec(List.of(MESSAGES));
            var store=new RevisionStore(db,codec);
            var releases=new ReleaseStore(db);
            var coordinator=new ActivationCoordinator(db,pg.transactions(),releases);
            var entries=new ArrayList<DeploymentPlan.Change>();
            pg.transactions().executeWithoutResult(_ -> {
                releases.lock("TEST");
                for (String code:List.of("CUSTOM.FIRST","CUSTOM.SECOND")) {
                    var id=store.register("TEST",MESSAGES.kind(),code,user).orElseThrow();
                    var saved=store.append(MESSAGES,id,code,1,new MessageDocument("대기","시험",true,false,List.of()),
                            null,VersionState.APPROVED,user);
                    entries.add(new DeploymentPlan.Change(id,saved.version(),MESSAGES.kind(),code,"대기",MESSAGES.menu(),false));
                }
                coordinator.managed("TEST",user,DeploymentPlan.waiting(DeploymentPlan.Cause.SAVE,"대상 없음",entries),List.of());
            });
            var query=new PendingDeploymentQuery(null,db,List.of(MESSAGES));
            var permissions=Set.of("sync-management:view",MESSAGES.menu()+":view",MESSAGES.menu()+":sync");
            var actor=new ManagementActor(user,"admin",UUID.randomUUID(),"TEST",permissions,"query");
            var rows=query.resolve(actor,null,null,Map.of("code",List.of("FIRST")));
            assertEquals(1,rows.size());
            var row=rows.getFirst();
            assertEquals("NO_TARGET",row.failure());
            assertEquals(2,row.entries().size());
            var selection=List.<PendingDeploymentQuery.Selection>of(new PendingDeploymentQuery.Selection(row.id(),row.digest()));
            for (var action : List.of(":view",":sync")) {
                var restricted=new ManagementActor(user,"admin",actor.sessionId(),"TEST",permissions,"query",
                        Map.<String,ObjectAccess>of(MESSAGES.menu()+action,new ObjectAccess(true,Set.of(entries.getLast().object()))));
                assertThrows(SafeFailure.class,()->query.resolve(restricted,selection,null,null));
            }
            assertTrue(store.move(entries.getLast().version(),List.of(VersionState.APPROVED),VersionState.WITHDRAWN,user));
            assertThrows(SafeFailure.class,()->query.resolve(actor,selection,null,null));
        }
    }
}
