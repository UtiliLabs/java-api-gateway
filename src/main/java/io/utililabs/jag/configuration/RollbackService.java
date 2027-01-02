package io.utililabs.jag.configuration;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.configuration.deployment.DeploymentPlan;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.revision.VersionState;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 이력에서 고른 성공 작업의 내용으로 새 운영 세대를 만든다. 사용자가 확인한 뒤 세대가 달라지면 중단한다. */
public final class RollbackService {
    private static final String PERMISSION = "deployment-history:sync";
    private final JdbcClient db;
    private final ManagementGuard guard;
    private final ReleaseStore releases;
    private final ReleaseReader reader;
    private final RevisionStore revisions;
    private final ConfigurationAuthority authority;
    private final ActivationCoordinator coordinator;
    private final AdministrationAudit audit;

    /** 변경 가드 및 설정 저장과 같은 DB 트랜잭션을 쓴다. */
    public RollbackService(JdbcClient db,ManagementGuard guard,ReleaseStore releases,ReleaseReader reader,
                           ConfigurationAuthority authority,ActivationCoordinator coordinator,AdministrationAudit audit,RevisionStore revisions) {
        this.revisions=revisions;
        this.db=db;
        this.guard=guard;
        this.releases=releases;
        this.reader=reader;
        this.authority=authority;
        this.coordinator=coordinator;
        this.audit=audit;
    }

    /** 조회 권한이 없는 대상은 개수로만 표시한다. */
    public record Target(String menu,String code,boolean removed) {}
    /** 원래 작업과 현재 세대, 복구할 세대를 함께 확인한다. */
    public record Impact(UUID source,long current,long target,List<Target> changes,int hidden,int affectedTrades,
                         List<DeploymentTarget> targets) {}
    /** 비밀번호가 포함된 자료를 문자열로 출력하지 않는다. */
    public record Command(long current,long target,List<DeploymentTarget> targets,boolean checked,String reason,char[] password) {
        @Override public String toString() { return "설정 복구 확인"; }
    }
    private record Prepared(Impact impact,RollbackPlan.Difference difference) {}
    private record Source(UUID release,long generation) {}

    /** 운영 중인 구성과 과거에 모든 대상이 확인한 구성의 차이를 읽는다. 저장·적용하지 않는다. */
    public Impact preview(UUID job) {
        return guard.readScoped(PERMISSION,actor -> {
            actor.require(PERMISSION);
            return prepare(actor,job,releases.active(actor.environment()),false).impact();
        });
    }

    /** 재인증한 사용자에게만 허용한다. 환경 잠금 안에서 검증·작업 접수·감사를 함께 확정한다. */
    public UUID restore(UUID job,Command command) {
        if (command==null || command.password()==null) throw SafeFailure.invalid("password","현재 비밀번호를 입력하세요.");
        try {
            return guard.confirmed(PERMISSION,command.password(),actor -> {
                var reason = Objects.toString(command.reason(),"").strip();
                if (!command.checked() || reason.isEmpty() || reason.length()>500 || reason.chars().anyMatch(Character::isISOControl))
                    throw SafeFailure.invalid("reason","영향 범위를 확인하고 사유를 1~500자로 입력하세요.");
                var pointer = releases.lock(actor.environment());
                if (pointer.generation()!=command.current()) throw SafeFailure.conflict();
                var prepared = prepare(actor,job,pointer,true);
                if (!prepared.impact().targets().equals(command.targets()))
                    throw SafeFailure.conflict("CONFIG.NODE_CHANGED","대상 서버 또는 기동이 달라졌습니다. 롤백 영향을 다시 확인하세요.");
                if (prepared.impact().target()!=command.target()) throw SafeFailure.conflict();
                var plan = DeploymentPlan.waiting(DeploymentPlan.Cause.ROLLBACK,reason,restoreVersions(actor,prepared));
                var deployment = coordinator.request(actor.environment(),actor.userId(),plan,job);
                // 잠금 뒤에도 다른 ID의 신규 기동은 합류할 수 있다. 실제 배정까지 같은 트랜잭션에서 대조한다.
                coordinator.requireDestinations(deployment,prepared.impact().targets());
                audit.record(actor,AuditEntry.of(AuditAction.ROLLBACK,"deployment-history",job,job.toString())
                        .reason(reason).linked(null,null,deployment).summary("현재 세대 "+pointer.generation()+
                                "에서 "+command.target()+"세대 내용으로 복구 요청 · "+prepared.difference().changes().size()+"건"));
                return deployment;
            });
        } finally {
            Arrays.fill(command.password(),(char)0);
        }
    }

    /** 과거 버전은 불변이다. 새 세대에서 그대로 참조해 실패한 복구가 승인 후보를 만들지 않게 한다. */
    private List<DeploymentPlan.Change> restoreVersions(ManagementActor actor,Prepared prepared) {
        for (var change : prepared.difference().changes()) {
            var head = revisions.lock(actor.environment(),change.kind(),change.code()).orElseThrow(SafeFailure::conflict);
            if (!head.object().equals(change.object())) throw SafeFailure.conflict();
            if (change.version()==null && !head.version().equals(head.active())
                    && head.stage()!=VersionState.REJECTED && head.stage()!=VersionState.WITHDRAWN)
                throw SafeFailure.conflict("CONFIG.BATCH_PENDING","복구 시 제외되는 설정에 미처리 후보가 있습니다. 후보를 먼저 정리하세요.");
        }
        return prepared.difference().changes();
    }

    private Prepared prepare(ManagementActor actor,UUID job,ReleaseStore.Active pointer,boolean lock) {
        actor.require("deployment-history:view");
        var source = JdbcRows.existing(db.sql("""
                SELECT r.snapshot_id,CAST(j.payload->>'from' AS bigint)+1 AS generation
                  FROM operation_job j JOIN release_snapshot r ON r.snapshot_id=CAST(j.payload->>'release' AS uuid)
                 WHERE j.kind='SYNC' AND j.payload->>'cause'<>'NODE_RESYNC' AND j.state='SUCCESS' AND j.scope=:env AND j.job_id=:job
                   AND r.environment=:env AND r.state='RETIRED' AND r.manifest_hash=j.digest
                """).param("job",job).param("env",actor.environment())
                .query((row,_)->new Source(row.getObject(1,UUID.class),row.getLong(2)))
                .optional());
        if (source.generation()>=pointer.generation()) throw SafeFailure.conflict();
        var active = authority.base(pointer);
        var previous = reader.items(source.release(),active.items());
        var difference = RollbackPlan.between(active.items(),previous);
        if (difference.changes().isEmpty()) throw SafeFailure.invalid("target","복구할 업무 설정 차이가 없습니다.");
        // 현재 키와 접근 정책을 유지한 상태에서 과거 참조 조합이 유효한지 다시 컴파일한다.
        var restored=authority.verified(active,difference.restored());
        var visible = difference.changes().stream().filter(c -> actor.scope(c.menu()+":view").allows(c.object()))
                .<Target>map(c -> new Target(c.menu(),c.code(),c.version()==null)).toList();
        var affected = CandidateGraph.impacted(active,restored,difference.changes().stream().map(value -> value.object()).toList());
        var targets=coordinator.destinations(actor.environment(),lock,difference.changes().stream().anyMatch(change -> change.gateway()));
        if (targets.isEmpty()) throw SafeFailure.conflict("CONFIG.NO_TARGET","롤백할 대상 서버가 없습니다. 인스턴스 상태를 확인하세요.");
        var impact = new Impact(job,pointer.generation(),source.generation(),visible,
                difference.changes().size()-visible.size(),affected.size(),targets);
        return new Prepared(impact,difference);
    }
}
