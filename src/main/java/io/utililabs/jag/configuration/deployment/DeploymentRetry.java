package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.DeploymentTarget;
import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.shared.*;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 전환이 끝난 운영 구성의 실패·미확인 대상에 한정한다. 전환 전 준비 실패는 적용 대기에서 처리한다. */
public final class DeploymentRetry {
    private static final String SYNC = "deployment-history:sync";
    private final JdbcClient db;
    private final ManagementGuard guard;
    private final ReleaseStore releases;
    private final ActivationCoordinator coordinator;
    private final AdministrationAudit audit;

    /** 적용 담당자와 노드가 동일한 작업 원장을 사용한다. */
    public DeploymentRetry(JdbcClient db,ManagementGuard guard,ReleaseStore releases,ActivationCoordinator coordinator,
                           AdministrationAudit audit) {
        this.db=db;
        this.guard=guard;
        this.releases=releases;
        this.coordinator=coordinator;
        this.audit=audit;
    }

    /** 확인창에서 본 최신 세대와 재적용 범위다. */
    public record Preview(long generation,List<DeploymentTarget> targets,List<String> offline) {}
    /** 서버가 다시 계산한 복구 가능 대상에서만 이름과 기동 번호가 일치하는 선택을 허용한다. */
    public record Command(Preview expected,String reason) {}
    private record Source(DeploymentPlan plan,byte[] digest) {}
    private record Selected(DeploymentLedger.Target target,String name,boolean alive) {}
    private record Decision(Source source,List<Selected> selected,Preview preview) {}

    /** 대상이 끊겼거나 교체되었으면 현재 기동이 정상 등록된 뒤 확인할 수 있다. */
    public Preview preview(UUID job) {
        return guard.readScoped(SYNC,actor -> {
            actor.require(SYNC);
            return select(actor,job,releases.active(actor.environment()),false).preview();
        });
    }

    /** 동일 환경의 운영 세대와 대상 기동을 고정한 트랜잭션에서 접수·감사를 함께 처리한다. */
    public UUID execute(UUID job,Command command) {
        return guard.change(SYNC,actor -> {
            if (command==null || command.expected()==null) throw SafeFailure.invalid("expected","대상을 다시 확인하세요.");
            var reason = InputDocument.of(java.util.Map.of("reason",java.util.Objects.toString(command.reason(),"")));
            var text = reason.text("reason",500);
            reason.finish();
            var decision = select(actor,job,releases.lock(actor.environment()),true);
            var selected=chosen(decision,command.expected());
            if (selected.isEmpty()) throw SafeFailure.invalid("targets","복구할 인스턴스를 선택하세요.");
            var old = decision.source().plan();
            var plan = new DeploymentPlan(DeploymentPlan.Cause.RETRY,text,old.changes(),old.base(),old.from(),old.release(),old.mode(),null,old.minimum());
            var id = coordinator.retry(actor.environment(),actor.userId(),job,plan,decision.source().digest(),
                    selected);
            audit.record(actor,AuditEntry.of(AuditAction.SYNC_ALL,"deployment-history",job,job.toString())
                    .reason(text).linked(null,null,id).summary("실패·미확인 인스턴스 "+selected.size()+"대 재적용"));
            return id;
        });
    }

    /** 이력 상세와 재적용 요청 모두 변경 묶음 전체의 현재 권한을 요구한다. */
    static boolean permitted(ManagementActor actor,List<DeploymentPlan.Change> changes) {
        return actor.can(SYNC) && actor.can("deployment-history:view") && !changes.isEmpty()
                && changes.stream().allMatch(change->actor.scope(change.menu()+":view").allows(change.object())
                && actor.scope(change.menu()+":sync").allows(change.object()));
    }

    private Decision select(ManagementActor actor,UUID job,ReleaseStore.Active active,boolean lock) {
        actor.require("deployment-history:view");
        // 원 작업과 같은 환경·운영 세대에서 아직 다른 재시도로 넘기지 않은 노드만 조회한다.
        var source=JdbcRows.required(db.sql("""
                SELECT j.payload,j.digest FROM operation_job j JOIN release_snapshot r ON r.snapshot_id=:release
                    AND r.manifest_hash=j.digest AND r.environment=j.scope
                 WHERE j.scope=:env AND j.kind='SYNC' AND j.payload->>'cause'<>'NODE_RESYNC' AND j.job_id=:job AND j.state='PARTIAL'
                   AND CAST(j.payload->>'release' AS uuid)=r.snapshot_id
                   AND CAST(j.payload->>'from' AS bigint)+1=:generation
                   AND NOT EXISTS (SELECT 1 FROM operation_job later WHERE later.kind='SYNC' AND later.scope=j.scope
                       AND later.state IN ('RUNNING','PENDING'))
                """).param("env",actor.environment()).param("job",job).param("generation",active.generation())
                .param("release",active.release()).query((row,_)->new Source(
                        JsonMapper.shared().readValue(row.getString(1),DeploymentPlan.class),row.getBytes(2)))
                .optional(), ()->SafeFailure.conflict("CONFIG.RETRY_STALE","현재 운영 세대의 최신 미확인 작업을 선택하세요."));
        // 이력 재적용도 대상별 동기화 권한이 회수되면 실행할 수 없다.
        if (!permitted(actor,source.plan().changes())) throw SafeFailure.forbidden();
        var selected=db.sql("""
                SELECT n.node_id,n.boot_id,n.node_name,n.lease_until>clock_timestamp() AND n.boot_id IS NOT NULL AND (n.service_port IS NOT NULL OR (:management AND n.management_port IS NOT NULL)) AND n.state NOT IN ('OFFLINE','EXCLUDED') AS alive
                  FROM node_instance n
                 WHERE n.environment=:env AND n.node_id IN (
                     SELECT remaining.node_id FROM operation_job j CROSS JOIN LATERAL (
                """ + NodeResult.OUTSTANDING + """
                     ) remaining WHERE j.job_id=:job AND j.scope=:env)
                 ORDER BY n.node_name
                """+(lock?" FOR SHARE OF n":"")).param("management",!source.plan().needsGateway()).param("env",actor.environment()).param("job",job)
                .query((row,_)->new Selected(new DeploymentLedger.Target(row.getObject(1,UUID.class),
                        row.getObject(2,UUID.class)),row.getString(3),row.getBoolean(4))).list();
        var visible=actor.scope("instances:view");
        var allowed=selected.stream().filter(item->visible.allows(item.target().node())).toList();
        if (allowed.isEmpty()) throw SafeFailure.conflict("CONFIG.NO_RETRY","재적용할 수 있는 인스턴스가 없습니다.");
        var online=allowed.stream().filter(item->item.alive()).toList();
        var offline=allowed.stream().filter(item->!item.alive()).map(item->item.name()).toList();
        return new Decision(source,online,new Preview(active.generation(),online.stream()
                .<DeploymentTarget>map(item->new DeploymentTarget(item.name(),item.target().boot())).toList(),offline));
    }

    private static List<DeploymentLedger.Target> chosen(Decision decision,Preview expected) {
        if (decision.preview().generation()!=expected.generation() || expected.targets()==null
                || expected.targets().size()>decision.selected().size()) throw SafeFailure.conflict();
        var requested=new java.util.HashSet<>(expected.targets());
        if (requested.size()!=expected.targets().size()) throw SafeFailure.conflict();
        var selected=decision.selected().stream()
                .filter(item->requested.contains(new DeploymentTarget(item.name(),item.target().boot())))
                .map(item->item.target()).toList();
        if (selected.size()!=requested.size()) throw SafeFailure.conflict("CONFIG.RETRY_STALE","선택한 인스턴스의 상태나 기동이 변경되었습니다.");
        return selected;
    }
}
