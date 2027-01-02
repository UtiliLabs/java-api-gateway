package io.utililabs.jag.approval.request;

import io.utililabs.jag.configuration.DeploymentTarget;
import io.utililabs.jag.approval.request.PendingDeploymentQuery.*;
import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.CandidateAuthority.Candidate;
import io.utililabs.jag.configuration.PendingConfiguration;
import io.utililabs.jag.configuration.DeploymentAvailability;
import io.utililabs.jag.configuration.PendingConfiguration.Expected;
import io.utililabs.jag.configuration.DeploymentPolicy.Mode;
import io.utililabs.jag.shared.*;
import java.util.*;
import java.time.*;
import tools.jackson.databind.json.JsonMapper;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 적용 대기의 계획·확정 경계다. 접수 직전 세대·기동·승인 봉인과 실제 권한을 다시 계산한다. */
public final class PendingDeploymentService {
    private final JdbcClient db;
    private final ManagementGuard guard;
    private final PendingDeploymentQuery query;
    private final PendingConfiguration pending;
    private final TradeApprovalService approvals;
    private final ConfigurationRequestStore requests;
    private final AdministrationAudit audit;

    /** 기존 승인 저장기·설정 컴파일러·감사 트랜잭션을 공유한다. */
    public PendingDeploymentService(ManagementGuard guard,PendingDeploymentQuery query,PendingConfiguration pending,
            TradeApprovalService approvals,JdbcClient db,
            AdministrationAudit audit) {
        this.db=db;
        this.guard=guard;
        this.query=query;
        this.pending=pending;
        this.approvals=approvals;
        this.requests=new ConfigurationRequestStore(db);
        this.audit=audit;
    }

    /** 명시적으로 고른 묶음 또는 검색 범위다. 전체 적용에는 all 확인이 필요하다. */
    public record Scope(List<Selection> selected,String menu,Map<String,List<String>> filters,boolean all,boolean cancel) {}
    /** 사용자가 본 신청·운영 세대·기동·참조 정보다. */
    public record Evidence(long generation,boolean cancel,List<Selection> selected,
                           List<DeploymentTarget> targets,TradeApprovalService.Preview renewal) {}
    /** 화면은 범위를 확정하기 전에 실제 포함된 모든 설정과 영향 거래 수를 표시한다. */
    public record Plan(Evidence evidence,List<Row> rows,int affected,List<String> rollingBlockers,DeploymentAvailability availability) {}
    /** 실행 요청에는 문서나 자격 증명이 들어가지 않는다. */
    public record Command(Scope scope,Evidence expected,String reason,Mode mode,Schedule schedule,Integer minimum) {}
    /** 예약에 봉인하는 승인 근거와 요청자가 확인한 최소 정상 수다. */
    record Reservation(Evidence evidence,Integer minimum) {}
    /** 시간대 코드는 서버에서 현재 사용 중인 IANA 이름으로 변환한다. */
    public record Schedule(LocalDateTime local,String zone) {}
    /** 재신청된 경우에만 approval을 반환한다. */
    public record Receipt(UUID deployment,UUID approval,boolean cancelled) {}
    private record Prepared(Plan plan,List<Expected> expected,PendingConfiguration.Prepared configuration) {}

    /** 계획은 설정·신청·노드 상태를 변경하지 않는다. */
    public Plan preview(Scope scope) {
        return guard.readScoped(PendingDeploymentQuery.VIEW,actor -> prepare(actor,scope,false).plan());
    }

    /** 실행과 감사 중 하나라도 실패하면 전부 취소한다. */
    public Receipt execute(Command command) {
        return guard.changeObject(PendingDeploymentQuery.VIEW,actor -> {
            if (command==null || command.expected()==null) throw SafeFailure.conflict();
            var input=InputDocument.of(Map.of("reason",Objects.toString(command.reason(),"")));
            var reason=input.text("reason",500);
            input.finish();
            var action=prepare(actor,command.scope(),true);
            var evidence=action.plan().evidence();
            if (!evidence.equals(command.expected())) throw SafeFailure.conflict();
            var mode=command.mode()==null ? Mode.ALL : command.mode();
            if (mode==Mode.ROLLING && !action.plan().rollingBlockers().isEmpty())
                throw SafeFailure.conflict("ROLLING_NOT_ALLOWED",action.plan().rollingBlockers().getFirst());
            requireAvailability(action.plan(),command.minimum());
            UUID job=null;
            if (command.schedule()!=null) {
                if (evidence.cancel() || evidence.renewal()!=null || evidence.targets().isEmpty()) throw SafeFailure.conflict();
                var schedule=command.schedule();
                var zone=JdbcRows.required(db.sql("""
                        SELECT item->>'name' FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
                        CROSS JOIN LATERAL jsonb_array_elements(v.document->'codes') c(item)
                        WHERE o.environment=:env AND o.object_type='COMMON_CODE' AND o.object_code='TIME_ZONE'
                          AND item->>'enabled'='true' AND item->>'code'=:zone
                        """).param("env",actor.environment()).param("zone",Objects.toString(schedule.zone(),""))
                        .query(String.class).optional(), ()->SafeFailure.invalid("zone","사용할 시간대를 선택하세요."));
                job=pending.reserve(actor,action.configuration(),mode,reason,execution(schedule.local(),zone),zone,
                        JsonMapper.shared().writeValueAsString(new Reservation(evidence,command.minimum())));
            } else if (evidence.cancel()) {
                pending.cancel(actor,action.expected());
            } else {
                if (evidence.targets().isEmpty())
                    throw SafeFailure.conflict("CONFIG.NO_TARGET","연결된 대상 인스턴스가 없습니다. 인스턴스 상태를 확인하세요.");
                if (evidence.renewal()!=null) {
                    var renewed=approvals.apply(actor,selection(action.plan().rows().getFirst()),reason,evidence.renewal().versions(),mode,evidence.renewal().policyChanged());
                    if (renewed.deployment()==null) return new Receipt(null,renewed.approval(),false);
                    job=renewed.deployment();
                } else {
                    job=pending.apply(actor,action.configuration(),reason,mode);
                }
                pending.requireDestinations(job,evidence.targets());
                pending.minimum(job,command.minimum());
            }
            for (var row : action.plan().rows()) {
                var entry=row.entries().getFirst();
                audit.record(actor,AuditEntry.of(evidence.cancel()?AuditAction.WITHDRAW:AuditAction.SYNC_ALL,
                        entry.menu(),entry.object(),entry.code()).linked(row.id(),null,job).reason(reason)
                        .summary((evidence.cancel()?"적용 대기 취소 ":command.schedule()!=null?"예약 적용 접수 ":"설정 적용 접수 ")+row.entries().size()+"건"));
            }
            return new Receipt(job,null,evidence.cancel());
        });
    }

    private static void requireAvailability(Plan plan,Integer minimum) {
        if (plan.availability()!=null) plan.availability().require(minimum);
        else if (minimum!=null) throw SafeFailure.invalid("minimum","업무 서버 대상에만 최소 정상 수를 지정하세요.");
    }

    static OffsetDateTime execution(LocalDateTime local,String zone) {
        return ScheduledTime.resolve(local,zone,"local");
    }

    /** 실행기 트랜잭션에서 신청 범위·기동·권한을 다시 검사한다. 변경된 예약은 자동 갱신하지 않는다. */
    void start(ManagementActor actor,UUID job,Reservation reservation,Mode mode,String reason) {
        var evidence=reservation.evidence();
        var action=prepare(actor,new Scope(evidence.selected(),null,null,false,false),true,job);
        if (!evidence.equals(action.plan().evidence())) throw SafeFailure.conflict();
        requireAvailability(action.plan(),reservation.minimum());
        pending.startReserved(actor,job,action.configuration(),mode,reason);
        pending.requireDestinations(job,evidence.targets());
        pending.minimum(job,reservation.minimum());
        audit.record(actor,AuditEntry.of(AuditAction.SYNC_ALL,"deployment-history",job,job.toString())
                .linked(null,null,job).reason(reason).summary("예약 적용 실행"));
    }

    /** 실행을 시작한 예약은 취소하지 않는다. 감사 실패 시 취소도 롤백한다. */
    public UUID withdraw(UUID job,Map<String,Object> body) {
        return guard.change("deployment-history:sync",actor->{
            actor.require("deployment-history:view");
            var input=InputDocument.of(body);
            var reason=input.text("reason",500);
            input.finish();
            pending.requireWithdrawal(actor,job);
            if (!withdraw(actor.environment(),job,"WITHDRAWN")) throw SafeFailure.conflict();
            audit.record(actor,withdrawal(job).reason(reason));
            return job;
        });
    }

    void reject(String env,UUID job,String code) {
        if (withdraw(env,job,code)) audit.record(env,null,job.toString(),withdrawal(job).summary(code));
    }

    private AuditEntry withdrawal(UUID job) {
        return AuditEntry.of(AuditAction.WITHDRAW,"deployment-history",job,job.toString()).linked(null,null,job);
    }

    private boolean withdraw(String env,UUID job,String code) {
        return db.sql("""
                UPDATE operation_job SET state='CANCELLED',completed_at=clock_timestamp(),last_error=:code
                 WHERE job_id=:job AND scope=:env AND kind='SYNC' AND state='SCHEDULED'
                """).param("job",job).param("env",env).param("code",code).update()==1;
    }

    private Prepared prepare(ManagementActor actor,Scope scope,boolean lock) {
        return prepare(actor,scope,lock,null);
    }

    private Prepared prepare(ManagementActor actor,Scope scope,boolean lock,UUID reservation) {
        if (scope==null || scope.all()==(scope.selected()!=null) || scope.cancel() && scope.all())
            throw SafeFailure.invalid("selected","취소할 때는 대상 묶음을 직접 선택하세요.");
        var active=pending.begin(actor,lock);
        var rows=query.resolve(actor,scope.selected(),scope.menu(),scope.filters(),reservation);
        // 미리보기·접수·예약 실행이 같은 경로를 사용한다. 정책 변경으로 막힌 대기 건은 취소할 수 있다.
        if (!scope.cancel()) approvals.requireManaged(actor,rows);
        var expected=new ArrayList<Expected>();
        boolean policyChanged=false;
        for (var row : rows) {
            var record=row.system() ? null : requests.select(actor,row.id(),row.digest(),lock);
            var approved=verified(record,row);
            if (!scope.cancel() && record!=null && approvals.needsReview(actor,record)) policyChanged=true;
            for (var e : row.entries()) {
                var candidate=approved.get(e.object());
                if (!row.system() && candidate==null) throw SafeFailure.conflict();
                expected.add(new Expected(e.object(),e.kind(),e.code(),e.revision(),e.version(),candidate));
            }
        }
        var config=pending.prepare(actor,active,expected,scope.cancel(),lock);
        TradeApprovalService.Preview renewal=null;
        if (policyChanged || !config.changedReferences().isEmpty()) {
            if (rows.size()!=1) throw SafeFailure.conflict("CONFIG.REFERENCES_CHANGED",
                    "참조 또는 결재 조건이 바뀐 승인 묶음을 개별 확인하세요.");
            renewal=approvals.preview(actor,selection(rows.getFirst()));
        }
        var targets=pending.destinations(actor,config,lock);
        var evidence=new Evidence(active.generation(),scope.cancel(),rows.stream()
                .<Selection>map(r->new Selection(r.id(),r.digest())).toList(),targets,renewal);
        return new Prepared(new Plan(evidence,rows,config.affected(),config.rollingBlockers(),pending.availability(actor,config)),expected,config);
    }

    private static TradeApprovalService.Selection selection(Row row) {
        return new TradeApprovalService.Selection(row.id(),row.digest());
    }

    private static Map<UUID,Candidate> verified(ConfigurationRequestStore.Request record,Row row) {
        if (record==null) return Map.of();
        if (!"APPROVED".equals(record.status())) throw SafeFailure.conflict();
        var contents=record.members().isEmpty() ? List.of(record.candidate()) : record.members();
        var items=new HashMap<UUID,Candidate>();
        for (var item : contents) items.put(item.object(),item);
        if (items.size()!=row.entries().size()) throw SafeFailure.conflict();
        return items;
    }
}
