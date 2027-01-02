package io.utililabs.jag.configuration;

import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.configuration.deployment.DeploymentAccess;
import io.utililabs.jag.configuration.deployment.DeploymentPlan;
import io.utililabs.jag.configuration.revision.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 적용 대기 묶음을 현재 운영본 위에서 한 번만 컴파일한다. 모든 변경은 호출자의 관리 트랜잭션에 참여한다. */
public final class PendingConfiguration {
    private final ConfigurationAuthority authority;
    private final DocumentCodec codec;
    private final ReleaseStore releases;
    private final ReleaseReader reader;
    private final RevisionStore revisions;
    private final ActivationCoordinator coordinator;
    private final JdbcClient db;

    /** 승인과 관리 저장이 같은 설정 버전·실행 엔진을 사용한다. */
    public PendingConfiguration(ConfigurationAuthority authority,DocumentCodec codec,ReleaseReader reader,
                                RevisionStore revisions,ActivationCoordinator coordinator,JdbcClient db,ReleaseStore releases) {
        this.authority=authority;
        this.releases=releases;
        this.codec=codec;
        this.reader=reader;
        this.revisions=revisions;
        this.coordinator=coordinator;
        this.db=db;
    }

    /** 취소 트랜잭션에서 예약 원본을 잠근다. 실행이 먼저 확정됐거나 권한이 회수된 묶음은 변경하지 않는다. */
    public void requireWithdrawal(ManagementActor actor,UUID job) {
        var changes=JdbcRows.required(db.sql("""
                SELECT payload->'changes' FROM operation_job
                 WHERE job_id=:job AND scope=:env AND kind='SYNC' AND state='SCHEDULED' FOR UPDATE
                """).param("job",job).param("env",actor.environment())
                .query((row,_)->tools.jackson.databind.json.JsonMapper.shared()
                        .readValue(row.getString(1),DeploymentPlan.Change[].class))
                .optional(),SafeFailure::conflict);
        if (!DeploymentAccess.permitted(db,actor,List.of(changes))) throw SafeFailure.forbidden();
    }

    /** 승인된 최소 정상 수와 가용한 업무 서버 수를 적용 확인창에 제공한다. */
    public DeploymentAvailability availability(ManagementActor actor,Prepared config) {
        return config.changes().stream().anyMatch(element -> element.gateway())
                ? DeploymentAvailability.read(db,actor.environment(),null) : null;
    }

    /** 적용 접수와 같은 트랜잭션에서 준비 작업에 사용자 지정 하한을 고정한다. */
    public void minimum(UUID job,Integer value) {
        if (value==null) return;
        if (db.sql("""
                UPDATE operation_job SET payload=jsonb_set(payload,'{minimum}',to_jsonb(CAST(:value AS integer)))
                 WHERE job_id=:job AND kind='SYNC' AND state='RUNNING' AND payload->>'cause'='APPLY'
                """).param("job",job).param("value",value).update()!=1) throw SafeFailure.conflict();
    }

    /** 승인에서 변경 직전 대조할 불변 운영 기준이다. */
    public record Basis(UUID release,long generation) {}

    /** 실행 시 신청과 개별 설정에 앞서 환경 잠금을 획득한다. */
    public Basis begin(ManagementActor actor,boolean lock) {
        var pointer=lock ? releases.lock(actor.environment()) : releases.active(actor.environment());
        return new Basis(pointer.release(),pointer.generation());
    }

    /** 실제로 배정할 대상만 반환한다. 관리 전용 노드는 업무 설정의 재적재 대상에서 제외한다. */
    public List<DeploymentTarget> destinations(ManagementActor actor,Prepared config,boolean lock) {
        if (config.changes().isEmpty()) return List.of();
        return coordinator.destinations(actor.environment(),lock,config.changes().stream().anyMatch(change -> change.gateway()));
    }

    /** 확인한 기동과 배정된 기동이 다르면 접수를 취소한다. */
    public void requireDestinations(UUID job,List<DeploymentTarget> expected) {
        coordinator.requireDestinations(job,expected);
    }

    /** 서버가 권한과 승인 묶음을 확인한 후 넘기는 항목이다. 폐기 요청만 version이 비어 있다. */
    public record Expected(UUID object,ConfigurationKind kind,String code,long revision,UUID version,
                           CandidateAuthority.Candidate approved) {}
    /** 민감한 문서 없이 참조를 다시 확인할 승인 건과 배포할 항목만 돌려준다. */
    public record Prepared(List<DeploymentPlan.Change> changes,List<UUID> changedReferences,int affected,List<String> rollingBlockers) {}

    /** 잠금 순서는 환경, 신청, 객체 순이다. 취소는 구성 컴파일이 실패한 경우에도 허용한다. */
    public Prepared prepare(ManagementActor actor,Basis active,List<Expected> expected,boolean cancel,boolean lock) {
        var base=cancel ? ConfigurationSnapshot.EMPTY : authority.base(new ReleaseStore.Active(active.release(),active.generation()));
        var items=new HashMap<>(base.items());
        var changes=new ArrayList<DeploymentPlan.Change>();
        var ids=new HashSet<UUID>();
        var blockers=new ArrayList<String>();
        for (var e : expected) {
            var type=codec.type(e.kind()).orElseThrow(SafeFailure::missing);
            actor.requireObject(type.menu()+":sync",e.object());
            actor.requireObject(type.menu()+":view",e.object());
            if (!ids.add(e.object()) || type.approval() && e.version()!=null && e.approved()==null) throw SafeFailure.conflict();
            if (lock) {
                var h=revisions.lock(actor.environment(),e.kind(),e.code()).orElseThrow(SafeFailure::conflict);
                if (!h.object().equals(e.object()) || h.revision()!=e.revision() || h.stage()!=VersionState.APPROVED
                        || h.state()==RevisionStore.ObjectState.RETIRED || (e.version()==null
                        ? !h.version().equals(h.active()) : !h.version().equals(e.version()) || h.version().equals(h.active())))
                    throw SafeFailure.conflict();
            }
            if (cancel) continue;
            var item=reader.latest(actor.environment(),type,e.code()).orElseThrow(SafeFailure::conflict);
            if (!item.id().equals(e.object()) || item.revision()!=e.revision()) throw SafeFailure.conflict();
            if (e.version()==null) {
                var current=items.remove(item.id());
                if (item.document().enabled() || current==null || !item.version().equals(current.version())
                        || items.values().stream().anyMatch(owner->owner.document().links().stream()
                            .anyMatch(link->link.kind()==e.kind() && link.code().equals(e.code())))) throw SafeFailure.conflict();
            } else {
                if (!item.version().equals(e.version()) || e.approved()!=null &&
                        !CandidateAuthority.describe(item,e.approved().dependencies()).equals(e.approved()))
                    throw SafeFailure.conflict();
                items.put(item.id(),item);
            }
            var problem=rollingBlocker(e.kind(),e.version()==null || !item.document().enabled());
            if (problem!=null) blockers.add(e.code()+" · "+problem);
            changes.add(new DeploymentPlan.Change(item.id(),e.version(),e.kind(),item.code(),item.document().name(),
                    type.menu(),type.gateway(),e.version()==null?item.version():null));
        }
        if (cancel) return new Prepared(List.of(),List.of(),0,List.of());
        var channels=expected.stream().filter(e->e.kind()==ConfigurationKind.ALERT_CHANNEL).map(e->e.code()).toList();
        if (!ReferenceAccess.canSyncOwners(actor,base,channels)) throw SafeFailure.forbidden();
        var combined=authority.verified(base,items);
        var changed=new ArrayList<UUID>();
        for (var e : expected) {
            if (e.approved()!=null && !e.approved().dependencies().equals(
                    CandidateGraph.dependencies(combined,items.get(e.object())))) changed.add(e.object());
        }
        return new Prepared(List.copyOf(changes),List.copyOf(changed),CandidateGraph.impacted(base,combined,ids).size(),List.copyOf(blockers));
    }


    /** 보안·한도·요청 처리가 노드마다 달라질 수 있는 변경은 전체 동시 적용만 허용한다. */
    static String rollingBlocker(ConfigurationKind kind,boolean removed) {
        return switch (kind) {
            case TRAFFIC,CAPACITY_GROUP -> "전체 인스턴스가 같은 한도를 사용해야 합니다.";
            case TIMEOUT,HEALTH,CB,RETRY,ASYNC -> "통신과 비동기 응답 처리 기준이 달라질 수 있습니다.";
            case AUTH_SERVER,ACCESS_POLICY,REFRESH_POLICY,SCOPE,CLIENT,KEY_ASSET,BUSINESS_IDP,RBAC ->
                    "인증과 접근 권한은 전체 인스턴스에 함께 반영합니다.";
            case ADAPTER,TRADE -> removed?"사용 중지와 삭제는 전체 인스턴스에 함께 반영합니다.":null;
            default -> null;
        };
    }

    /** 참조가 승인 때와 같은 경우만 한 번의 전환으로 요청한다. */
    public UUID apply(ManagementActor actor,Prepared prepared,String reason,DeploymentPolicy.Mode mode) {
        if (prepared.changes().isEmpty() || !prepared.changedReferences().isEmpty()) throw SafeFailure.conflict();
        return coordinator.request(actor.environment(),actor.userId(),
                new DeploymentPlan(DeploymentPlan.Cause.APPLY,reason,prepared.changes(),null,null,null,mode),null);
    }

    /** 시각·시간대·승인 근거만 추가로 보관한다. 요청자가 지정한 임의 버전을 사용하지 않는다. */
    public UUID reserve(ManagementActor actor,Prepared prepared,DeploymentPolicy.Mode mode,String reason,
                        java.time.OffsetDateTime execution,String zone,String evidence) {
        return coordinator.reserve(actor.environment(),actor.userId(),scheduled(actor,prepared,mode,reason),execution,zone,evidence);
    }

    /** 예약 당시와 동일한 운영 기준과 변경인지 비교하고 원래 작업 번호로 실행한다. */
    public void startReserved(ManagementActor actor,UUID job,Prepared prepared,DeploymentPolicy.Mode mode,String reason) {
        coordinator.startReserved(job,actor.environment(),actor.userId(),scheduled(actor,prepared,mode,reason));
    }

    private DeploymentPlan scheduled(ManagementActor actor,Prepared config,DeploymentPolicy.Mode mode,String reason) {
        if (config.changes().isEmpty() || !config.changedReferences().isEmpty() ||
                mode==DeploymentPolicy.Mode.ROLLING && !config.rollingBlockers().isEmpty()) throw SafeFailure.conflict();
        var current=releases.active(actor.environment());
        return new DeploymentPlan(DeploymentPlan.Cause.APPLY,reason,config.changes(),current.release(),current.generation(),null,mode);
    }

    /** 완료된 승인 기록과 운영 버전은 보존한다. 폐기 요청은 객체 수정 시각으로 이전 접수를 닫는다. */
    public void cancel(ManagementActor actor,List<Expected> expected) {
        for (var item : expected) {
            actor.requireObject(codec.type(item.kind()).orElseThrow(SafeFailure::missing).menu()+":sync",item.object());
            if (item.version()!=null && !revisions.move(item.version(),List.of(VersionState.APPROVED),
                    VersionState.WITHDRAWN,actor.userId())) throw SafeFailure.conflict();
            int changed=db.sql("UPDATE config_object SET updated_by=:actor,updated_at="+RowRevision.TOUCHED
                    +" WHERE object_id=:object AND environment=:env AND state<>'RETIRED'")
                    .param("actor",actor.userId()).param("object",item.object()).param("env",actor.environment()).update();
            if (changed!=1) throw SafeFailure.conflict();
        }
    }
}
