package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.DeploymentTarget;
import static java.util.Objects.requireNonNull;
import io.utililabs.jag.configuration.DeploymentPolicy;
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
                                          applied_snapshot_id, applied_generation, service_port, lease_until,ready)
                SELECT :node, :name, environment, 'it', :boot, 'READY', snapshot_id, generation,
                       CASE WHEN :gateway THEN 8443 END, clock_timestamp() + interval '5 minutes',true
                  FROM active_release WHERE environment = 'TEST'
                """).param("node", node.id()).param("name", name).param("boot", node.boot())
                .param("gateway", gateway).update();
        return node;
    }

    @Test
    void retiringRequiresTheConfirmedBootAndOfflineLease() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var node=join(db,"RETIRE",true);
            var query=new InstanceStatusQuery(null,db);
            var actor=new io.utililabs.jag.shared.ManagementActor(UUID.randomUUID(),"operator",null,"TEST",
                    java.util.Set.of("instances:view","instances:operate"),"test");
            var command=new InstanceMembership.Command(node.boot(),null,false,true,"철거 확인");
            pg.transactions().executeWithoutResult(_->{
                db.sql("UPDATE node_instance SET heartbeat_at=NULL WHERE node_id=:node").param("node",node.id()).update();
                assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->query.requireMembership(actor,node.name(),command));
                db.sql("UPDATE node_instance SET lease_until=clock_timestamp(),ready=false WHERE node_id=:node")
                        .param("node",node.id()).update();
                assertEquals(node.id(),query.requireMembership(actor,node.name(),command));
                db.sql("UPDATE node_instance SET boot_id=:newBoot WHERE node_id=:node")
                        .param("newBoot",UUID.randomUUID()).param("node",node.id()).update();
                assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->query.requireMembership(actor,node.name(),command));
            });
        }
    }

    @Test
    void expansionAndRoleChangesDoNotRewriteEarlierTargets() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var ledger=new DeploymentLedger(db);
            var admin=join(db,"ADMIN",false);
            var gateway=join(db,"GATEWAY",true);
            db.sql("UPDATE node_instance SET management_port=9443 WHERE node_id=:id").param("id",admin.id()).update();
            var before=ledger.targets("TEST",false);
            assertEquals(List.of(gateway.id()),before.stream().map(value -> value.node()).toList());
            var combined=join(db,"BOTH",true);
            db.sql("UPDATE node_instance SET management_port=9443 WHERE node_id=:id").param("id",combined.id()).update();
            assertEquals(2,ledger.targets("TEST",false).size());
            assertEquals(1,before.size());
            db.sql("UPDATE node_instance SET state='EXCLUDED',lease_until=clock_timestamp(),ready=false WHERE node_id=:id")
                    .param("id",gateway.id()).update();
            assertEquals(List.of(combined.id()),ledger.targets("TEST",false).stream().map(value -> value.node()).toList());
            db.sql("UPDATE node_instance SET service_port=NULL,boot_id=:boot WHERE node_id=:id")
                    .param("id",combined.id()).param("boot",UUID.randomUUID()).update();
            assertTrue(ledger.targets("TEST",false).isEmpty());
            assertEquals(2,ledger.targets("TEST",false,false).size());
        }
    }

    @Test
    void onlyReadyGatewaysCountAndOperatorsCannotLowerTheFloor() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var gateway=join(db,"WORK",true);
            join(db,"ADMIN",false);
            var status=io.utililabs.jag.configuration.DeploymentAvailability.read(db,"TEST",null);
            assertEquals(1,status.total());
            assertEquals(1,status.ready());
            assertDoesNotThrow(()->status.require(1));
            assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->status.require(0));
            assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->status.require(2));
            db.sql("UPDATE node_instance SET ready=false WHERE node_id=:id").param("id",gateway.id()).update();
            var unavailable=io.utililabs.jag.configuration.DeploymentAvailability.read(db,"TEST",null);
            assertEquals(0,unavailable.ready());
            assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->unavailable.require(1));
        }
    }

    @Test
    void reloadRequiresTheExactCommandAndBootWithoutAdvancingGeneration() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var releases=new ReleaseStore(db);
            var active=releases.active("TEST");
            var node=join(db,"RELOAD",true);
            var actor=db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var digest=db.sql("SELECT manifest_hash FROM release_snapshot WHERE snapshot_id=:id")
                    .param("id",active.release()).query(byte[].class).single();
            var hex=java.util.HexFormat.of().formatHex(digest);
            var changes=List.<DeploymentPlan.Change>of(new DeploymentPlan.Change(node.id(),null,null,"RELOAD","RELOAD","instances",true));
            var plan=new DeploymentPlan(DeploymentPlan.Cause.NODE_RESYNC,"재적재",changes,
                    active.release(),active.generation()-1,active.release());
            var coordinator=new ActivationCoordinator(db,pg.transactions(),releases);
            var job=pg.transactions().execute(_->{
                releases.lock("TEST");
                return coordinator.retry("TEST",actor,null,plan,digest,
                        List.<DeploymentLedger.Target>of(new DeploymentLedger.Target(node.id(),node.boot(),"RELOAD")));
            });
            var assignments=new NodeAssignments(db,"TEST",pg.transactions());
            assertTrue(assignments.read(node).reload());
            // 같은 기동이라도 임대가 끝난 뒤 도착한 보고는 복구가 확인될 때까지 반영하지 않는다.
            db.sql("UPDATE node_instance SET lease_until=clock_timestamp() WHERE node_id=:id").param("id",node.id()).update();
            var disconnected=assignments.read(node);
            assertTrue(disconnected.owner());
            assertFalse(disconnected.live());
            assertFalse(assignments.applied(node,active.release(),active.generation(),hex,List.of(),job));
            assignments.behind(node,active.generation(),"DELAYED");
            assertTrue(db.sql("SELECT last_sync_attempt_at IS NULL FROM node_instance WHERE node_id=:id")
                    .param("id",node.id()).query(Boolean.class).single());
            assertEquals(NodeResult.RUNNING,assignments.read(node).state());
            db.sql("UPDATE node_instance SET lease_until=clock_timestamp()+interval '5 minutes' WHERE node_id=:id")
                    .param("id",node.id()).update();
            assertTrue(assignments.read(node).live());
            var old=new NodeIdentity(node.id(),"RELOAD",UUID.randomUUID(),1);
            assertFalse(assignments.applied(old,active.release(),active.generation(),hex,List.of(),job));
            assertFalse(assignments.applied(node,active.release(),active.generation(),hex,List.of("adapters"),UUID.randomUUID()));
            assertTrue(db.sql("SELECT last_sync_success_at IS NULL FROM node_instance WHERE node_id=:id")
                    .param("id",node.id()).query(Boolean.class).single());
            assertEquals(0,db.sql("SELECT count(*) FROM node_cache_state WHERE node_id=:id")
                    .param("id",node.id()).query(Integer.class).single());
            assertTrue(assignments.read(node).reload());
            assertTrue(assignments.applied(node,active.release(),active.generation(),hex,List.of(),job));
            assertEquals(NodeResult.SUCCESS,assignments.read(node).state());
            coordinator.advance("TEST");
            assertEquals(active,releases.active("TEST"));
            assertFalse(assignments.read(node).reload());
        }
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
            var plan = pg.transactions().execute(_ -> {
                releases.lock("TEST");
                var id = store.register("TEST", MESSAGES.kind(), "CUSTOM.DEPLOY", actor).orElseThrow();
                var item = store.append(MESSAGES, id, "CUSTOM.DEPLOY", 1,
                        new MessageDocument("전환", "점검", true, false, List.of()), null, VersionState.APPROVED, actor);
                // 공통 메시지 자료로 거래 노드가 반드시 필요한 작업의 대상 판정을 분리해 본다.
                var change = new DeploymentPlan.Change(id, item.version(), MESSAGES.kind(), item.code(),
                        item.document().name(), MESSAGES.menu(), true);
                var request = DeploymentPlan.waiting(DeploymentPlan.Cause.SAVE, null, List.<DeploymentPlan.Change>of(change));
                first.request("TEST", actor, request, null);
                return request;
            });
            var pending = assignments.read(gateway);
            // 미리보기와 실제 배정은 업무 기동 기준으로 일치해야 한다. 관리 전용·다른 기동은 포함할 수 없다.
            var expected=new DeploymentTarget(gateway.name(),gateway.boot());
            first.requireDestinations(pending.job(),List.<DeploymentTarget>of(expected));
            assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->first.requireDestinations(pending.job(),
                    List.<DeploymentTarget>of(new DeploymentTarget(gateway.name(),UUID.randomUUID()))));
            assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->first.requireDestinations(pending.job(),
                    List.<DeploymentTarget>of(expected,new DeploymentTarget(admin.name(),admin.boot()))));
            assertEquals(NodeResult.PENDING, pending.state());
            assertNull(assignments.read(admin).state());
            assignments.prepared(gateway, pending.job());
            db.sql("UPDATE operation_job SET expires_at = clock_timestamp() WHERE job_id = :id")
                    .param("id", pending.job()).update();
            second.advance("TEST");
            assertEquals(before, releases.active("TEST"));
            assertNull(assignments.read(gateway).job());
            pg.runtime(_ -> {
                releases.lock("TEST");
                second.request("TEST", actor, plan, pending.job());
            });
            var retry = assignments.read(gateway);
            assignments.prepared(gateway, retry.job());
            pg.runtime(_ -> first.advance("TEST"));
            second.advance("TEST");
            var active = releases.active("TEST");
            assertEquals(retry.candidate(), active.release());
            assertEquals(before.generation() + 1, active.generation());
            var digest = db.sql("SELECT encode(manifest_hash, 'hex') FROM release_snapshot WHERE snapshot_id = :id")
                    .param("id", active.release()).query(String.class).single();
            assertTrue(assignments.applied(gateway, active.release(), active.generation(), digest, requireNonNull(plan).menus()));
            second.advance("TEST");
            first.advance("TEST");
            assertEquals(active, releases.active("TEST"));
            assertEquals("SUCCESS", db.sql("SELECT state FROM operation_job WHERE job_id = :id")
                    .param("id", retry.job()).query(String.class).single());
            // 재기동은 최신 작성 버전 대신 직전 확정 운영본을 읽는다. 캐시가 없는 기동을 모사한다.
            var live=requireNonNull(plan).changes().getFirst();
            var reader=new io.utililabs.jag.configuration.revision.ReleaseReader(db,new DocumentCodec(List.of(MESSAGES)));
            var proposed=pg.transactions().execute(_->store.append(MESSAGES,live.object(),live.code(),2,
                    new MessageDocument("수정 신청","운영 반영 전",true,false,List.of()),null,VersionState.SUBMITTED,actor));
            var restarted=join(db,"RESTART",true);
            var assigned=assignments.read(restarted);
            assertEquals(active.release(),assigned.release());
            assertEquals(live.version(),reader.items(assigned.release(),java.util.Map.of()).get(live.object()).version());
            assertTrue(store.move(requireNonNull(proposed).version(),List.of(VersionState.SUBMITTED),VersionState.REJECTED,actor));
            assertEquals(live.version(),reader.items(assignments.read(restarted).release(),java.util.Map.of())
                    .get(live.object()).version());
        }
    }

    @Test
    void retryConfirmsOnlyMissingNodeWithoutRewritingHistory() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var db = pg.owner();
            var releases = new ReleaseStore(db);
            var coordinator = new ActivationCoordinator(db,pg.transactions(),releases);
            var actor = db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var first = join(db,"EXEC1",true);
            var second = join(db,"EXEC2",true);
            var nodes = new NodeAssignments(db,"TEST",pg.transactions());
            var store = new RevisionStore(db,new DocumentCodec(List.of(MESSAGES)));
            var ledger = new DeploymentLedger(db);
            var start = pg.transactions().execute(_ -> {
                releases.lock("TEST");
                var object = store.register("TEST",MESSAGES.kind(),"CUSTOM.RETRY",actor).orElseThrow();
                var item = store.append(MESSAGES,object,"CUSTOM.RETRY",1,
                        new MessageDocument("재확인","시험",true,false,List.of()),null,VersionState.APPROVED,actor);
                var change = new DeploymentPlan.Change(object,item.version(),MESSAGES.kind(),item.code(),
                        item.document().name(),MESSAGES.menu(),true);
                return coordinator.request("TEST",actor,DeploymentPlan.waiting(DeploymentPlan.Cause.SAVE,
                        "전체 적용",List.<DeploymentPlan.Change>of(change)),null);
            });
            nodes.prepared(first,start);
            nodes.prepared(second,start);
            coordinator.advance("TEST");
            var plan = ledger.running("TEST").orElseThrow().plan();
            var active = releases.active("TEST");
            var digest = db.sql("SELECT digest FROM operation_job WHERE job_id=:job").param("job",start)
                    .query(byte[].class).single();
            String hash = java.util.HexFormat.of().formatHex(digest);
            assertTrue(nodes.applied(first,active.release(),active.generation(),hash,plan.menus()));
            db.sql("UPDATE operation_job SET expires_at=clock_timestamp() WHERE job_id=:job").param("job",start).update();
            coordinator.advance("TEST");
            var history = ledger.results(start);
            assertTrue(history.stream().anyMatch(r -> r.node().equals(second.id()) && r.state()==NodeResult.UNKNOWN));
            // 지연 도착한 확인도 완료된 이력의 증거를 바꿀 수 없다.
            assertTrue(nodes.applied(second,active.release(),active.generation(),hash,plan.menus()));
            var retry = pg.transactions().execute(_ -> {
                releases.lock("TEST");
                return coordinator.retry("TEST",actor,start,new DeploymentPlan(DeploymentPlan.Cause.RETRY,
                        "미확인 재시도",plan.changes(),plan.base(),plan.from(),plan.release()),digest,
                        List.<DeploymentLedger.Target>of(new DeploymentLedger.Target(second.id(),second.boot())));
            });
            assertNull(nodes.read(first).state());
            assertEquals(NodeResult.RUNNING,nodes.read(second).state());
            assertTrue(nodes.applied(second,active.release(),active.generation(),hash,plan.menus()));
            coordinator.advance("TEST");
            assertEquals(active,releases.active("TEST"));
            assertEquals(java.util.Set.copyOf(history),java.util.Set.copyOf(ledger.results(start)));
            assertEquals(1,ledger.results(retry).size());
            assertEquals(NodeResult.SUCCESS,ledger.results(retry).getFirst().state());
            assertEquals("SUCCESS",db.sql("SELECT state FROM operation_job WHERE job_id=:job")
                    .param("job",retry).query(String.class).single());
        }
    }

    @Test
    void rollingWaitsForHealthyHeartbeatAndStopsBeforeThirdNode() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var first=join(db,"EXEC1",true);
            var second=join(db,"EXEC2",true);
            var third=join(db,"EXEC3",true);
            var releases=new ReleaseStore(db);
            var previous=releases.active("TEST");
            var coordinator=new ActivationCoordinator(db,pg.transactions(),releases);
            var nodes=new NodeAssignments(db,"TEST",pg.transactions());
            var actor=db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var job=pg.transactions().execute(_ -> {
                releases.lock("TEST");
                var store=new RevisionStore(db,new DocumentCodec(List.of(MESSAGES)));
                var id=store.register("TEST",MESSAGES.kind(),"CUSTOM.ROLLING",actor).orElseThrow();
                var item=store.append(MESSAGES,id,"CUSTOM.ROLLING",1,new MessageDocument("순차","시험",true,false,
                        List.of()),null,VersionState.APPROVED,actor);
                var change=new DeploymentPlan.Change(id,item.version(),MESSAGES.kind(),item.code(),
                        item.document().name(),MESSAGES.menu(),true);
                return coordinator.request("TEST",actor,new DeploymentPlan(DeploymentPlan.Cause.APPLY,"순차 전환",
                        List.<DeploymentPlan.Change>of(change),null,null,null,DeploymentPolicy.Mode.ROLLING),null);
            });
            assertEquals(NodeResult.PENDING,nodes.read(first).state());
            assertNull(nodes.read(second).state());
            nodes.prepared(second,job);
            nodes.prepared(first,job);
            coordinator.advance("TEST");
            var active=releases.active("TEST");
            assertEquals(previous.generation()+1,active.generation());
            assertEquals(previous.release(),nodes.read(second).release());
            var digest=db.sql("SELECT encode(digest,'hex') FROM operation_job WHERE job_id=:id").param("id",job)
                    .query(String.class).single();
            assertFalse(nodes.applied(third,active.release(),active.generation(),digest,List.of(MESSAGES.menu())));
            assertTrue(nodes.applied(first,active.release(),active.generation(),digest,List.of(MESSAGES.menu())));
            coordinator.advance("TEST");
            assertNull(nodes.read(second).state());
            db.sql("UPDATE node_instance SET ready=true,state='READY',heartbeat_at=clock_timestamp() WHERE node_id=:node")
                    .param("node",first.id()).update();
            coordinator.advance("TEST");
            assertEquals(NodeResult.PENDING,nodes.read(second).state());
            nodes.failed(second,job,"INVALID","준비 실패");
            coordinator.advance("TEST");
            assertEquals("PARTIAL",db.sql("SELECT state FROM operation_job WHERE job_id=:id").param("id",job)
                    .query(String.class).single());
            assertEquals(active.release(),nodes.read(first).release());
            assertEquals(previous.release(),nodes.read(second).release());
            assertEquals(previous.release(),nodes.read(third).release());
            var restarted=new NodeIdentity(third.id(),third.name(),UUID.randomUUID(),2);
            db.sql("UPDATE node_instance SET boot_id=:boot WHERE node_id=:node")
                    .param("boot",restarted.boot()).param("node",third.id()).update();
            assertEquals(previous.release(),nodes.read(restarted).release());
            assertTrue(RollingDeployment.unfinished(db,"TEST"));

            // 두 번째 서버만 복구하는 동안에도 세 번째 서버의 배정과 원래 이력은 유지한다.
            var original=db.sql("SELECT payload FROM operation_job WHERE job_id=:id").param("id",job)
                    .query((r,_)->tools.jackson.databind.json.JsonMapper.shared().readValue(r.getString(1),DeploymentPlan.class)).single();
            var retryPlan=new DeploymentPlan(DeploymentPlan.Cause.RETRY,"선택 복구",original.changes(),
                    original.base(),original.from(),original.release(),original.mode());
            for (var target:List.<NodeIdentity>of(second,restarted)) {
                var retry=pg.transactions().execute(_->{
                    releases.lock("TEST");
                    return coordinator.retry("TEST",actor,job,retryPlan,java.util.HexFormat.of().parseHex(digest),
                            List.<DeploymentLedger.Target>of(new DeploymentLedger.Target(target.id(),target.boot())));
                });
                assertEquals(previous.release(),nodes.read(restarted).release());
                assertEquals(NodeResult.PENDING,nodes.read(target).state());
                nodes.prepared(target,retry);
                assertTrue(nodes.applied(target,active.release(),active.generation(),digest,retryPlan.menus()));
                db.sql("UPDATE node_instance SET ready=true,state='READY',heartbeat_at=clock_timestamp() WHERE node_id=:node")
                        .param("node",target.id()).update();
                coordinator.advance("TEST");
                assertEquals(target.equals(second),RollingDeployment.unfinished(db,"TEST"));
                assertEquals(target.equals(restarted),DeploymentConfirmation.settled(db,retry));
                assertTrue(DeploymentConfirmation.restorable(db,"TEST",retry).isEmpty());
                assertEquals(active.release(),nodes.read(target).release());
            }
            assertEquals(active, releases.active("TEST"));
            assertEquals("PARTIAL",db.sql("SELECT state FROM operation_job WHERE job_id=:id").param("id",job)
                    .query(String.class).single());
        }
    }
}
