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

    @Test
    void retirementIsBoundToDisabledVersionAndCannotReappearAfterCancellation() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var user=db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var store=new RevisionStore(db,new DocumentCodec(List.of(MESSAGES)));
            var releases=new ReleaseStore(db);
            var coordinator=new ActivationCoordinator(db,pg.transactions(),releases);
            String code="CUSTOM.RETIRE";
            var item=Objects.requireNonNull(pg.transactions().execute(_ -> {
                var base=releases.lock("TEST");
                var object=store.register("TEST",MESSAGES.kind(),code,user).orElseThrow();
                var saved=store.append(MESSAGES,object,code,1,new MessageDocument("폐기","시험",false,false,List.of()),
                        null,VersionState.APPROVED,user);
                var changes=List.<ReleaseStore.Change>of(new ReleaseStore.Change(object,saved.version(),MESSAGES.menu()));
                var opened=releases.open("TEST",base.release(),changes);
                releases.activate("TEST",base,opened.release(),changes);
                return saved;
            }));
            var change=new DeploymentPlan.Change(item.id(),null,MESSAGES.kind(),code,"폐기",MESSAGES.menu(),false,item.version());
            var plan=DeploymentPlan.waiting(DeploymentPlan.Cause.SAVE,"사용 종료",List.<DeploymentPlan.Change>of(change));
            pg.transactions().executeWithoutResult(_ -> {
                releases.lock("TEST");
                coordinator.defer("TEST",user,plan,List.of());
            });
            var query=new PendingDeploymentQuery(null,db,List.of(MESSAGES));
            var permissions=Set.of("sync-management:view",MESSAGES.menu()+":view",MESSAGES.menu()+":sync");
            var actor=new ManagementActor(user,"admin",UUID.randomUUID(),"TEST",permissions,"query");
            var rows=query.resolve(actor,null,null,Map.of("code",List.of("RETIRE")));
            assertEquals(1,rows.size());
            assertNull(rows.getFirst().entries().getFirst().version());
            assertThrows(SafeFailure.class,()->coordinator.defer("TEST",user,plan,List.of()));
            db.sql("UPDATE config_object SET updated_at="+RowRevision.TOUCHED+" WHERE object_id=:object")
                    .param("object",item.id()).update();
            var selection=new PendingDeploymentQuery.Selection(rows.getFirst().id(),rows.getFirst().digest());
            assertThrows(SafeFailure.class,()->query.resolve(actor,List.<PendingDeploymentQuery.Selection>of(selection),null,null));
        }
    }
}
