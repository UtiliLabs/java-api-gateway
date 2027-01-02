package io.utililabs.jag.approval.request;

import io.utililabs.jag.approval.request.PendingDeploymentQuery.*;
import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.CandidateAuthority.Candidate;
import io.utililabs.jag.configuration.PendingConfiguration;
import io.utililabs.jag.configuration.PendingConfiguration.Expected;
import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.configuration.deployment.DeploymentPlan.Mode;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 적용 대기의 계획·확정 경계다. 접수 직전 세대·기동·승인 봉인과 실제 권한을 다시 계산한다. */
public final class PendingDeploymentService {
    private final ManagementGuard guard;
    private final PendingDeploymentQuery query;
    private final PendingConfiguration pending;
    private final ReleaseStore releases;
    private final ActivationCoordinator coordinator;
    private final TradeApprovalService approvals;
    private final ConfigurationRequestStore requests;
    private final AdministrationAudit audit;

    /** 기존 승인 저장기·설정 컴파일러·감사 트랜잭션을 공유한다. */
    public PendingDeploymentService(ManagementGuard guard,PendingDeploymentQuery query,PendingConfiguration pending,
            ReleaseStore releases,ActivationCoordinator coordinator,TradeApprovalService approvals,JdbcClient db,
            AdministrationAudit audit) {
        this.guard=guard;
        this.query=query;
        this.pending=pending;
        this.releases=releases;
        this.coordinator=coordinator;
        this.approvals=approvals;
        this.requests=new ConfigurationRequestStore(db);
        this.audit=audit;
    }

    /** 명시적으로 고른 묶음 또는 검색 범위다. 전체 적용에는 all 확인이 필요하다. */
    public record Scope(List<Selection> selected,String menu,Map<String,List<String>> filters,boolean all,boolean cancel) {}
    /** 사용자가 본 신청·운영 세대·기동·참조 정보다. */
    public record Evidence(long generation,boolean cancel,List<Selection> selected,
                           List<ActivationCoordinator.Destination> targets,TradeApprovalService.Preview renewal) {}
    /** 화면은 범위를 확정하기 전에 실제 포함된 모든 설정과 영향 거래 수를 표시한다. */
    public record Plan(Evidence evidence,List<Row> rows,int affected,List<String> rollingBlockers) {}
    /** 실행 요청에는 문서나 자격 증명이 들어가지 않는다. */
    public record Command(Scope scope,Evidence expected,String reason,Mode mode) {}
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
            UUID job=null;
            if (evidence.cancel()) {
                pending.cancel(actor,action.expected());
            } else {
                if (evidence.targets().isEmpty())
                    throw SafeFailure.conflict("CONFIG.NO_TARGET","연결된 대상 인스턴스가 없습니다. 인스턴스 상태를 확인하세요.");
                if (evidence.renewal()!=null) {
                    var renewed=approvals.apply(actor,selection(action.plan().rows().getFirst()),reason,evidence.renewal().versions(),mode);
                    if (renewed.deployment()==null) return new Receipt(null,renewed.approval(),false);
                    job=renewed.deployment();
                } else {
                    job=pending.apply(actor,action.configuration(),reason,mode);
                }
                coordinator.requireDestinations(job,evidence.targets());
            }
            for (var row : action.plan().rows()) {
                var entry=row.entries().getFirst();
                audit.record(actor,AuditEntry.of(evidence.cancel()?AuditAction.WITHDRAW:AuditAction.SYNC_ALL,
                        entry.menu(),entry.object(),entry.code()).linked(row.id(),null,job).reason(reason)
                        .summary((evidence.cancel()?"적용 대기 취소 ":"설정 적용 접수 ")+row.entries().size()+"건"));
            }
            return new Receipt(job,null,evidence.cancel());
        });
    }

    private Prepared prepare(ManagementActor actor,Scope scope,boolean lock) {
        if (scope==null || scope.all()==(scope.selected()!=null) || scope.cancel() && scope.all())
            throw SafeFailure.invalid("selected","취소할 때는 대상 묶음을 직접 선택하세요.");
        var active=lock ? releases.lock(actor.environment()) : releases.active(actor.environment());
        var rows=query.resolve(actor,scope.selected(),scope.menu(),scope.filters());
        var expected=new ArrayList<Expected>();
        for (var row : rows) {
            var approved=verified(actor,row,lock);
            for (var e : row.entries()) {
                var candidate=approved.get(e.object());
                if (!row.system() && candidate==null) throw SafeFailure.conflict();
                expected.add(new Expected(e.object(),e.kind(),e.code(),e.revision(),e.version(),candidate));
            }
        }
        var config=pending.prepare(actor,active,expected,scope.cancel(),lock);
        TradeApprovalService.Preview renewal=null;
        if (!config.changedReferences().isEmpty()) {
            if (rows.size()!=1) throw SafeFailure.conflict("CONFIG.REFERENCES_CHANGED",
                    "참조가 바뀐 설정이 있습니다. 관련 설정을 먼저 적용한 뒤 해당 승인 묶음을 따로 확인하세요.");
            renewal=approvals.preview(actor,selection(rows.getFirst()));
        }
        var targets=scope.cancel() ? List.<ActivationCoordinator.Destination>of() :
                coordinator.destinations(actor.environment(),config.changes().stream().anyMatch(c -> c.gateway()),lock);
        var evidence=new Evidence(active.generation(),scope.cancel(),rows.stream()
                .map(r->new Selection(r.id(),r.digest())).toList(),targets,renewal);
        return new Prepared(new Plan(evidence,rows,config.affected(),config.rollingBlockers()),expected,config);
    }

    private static TradeApprovalService.Selection selection(Row row) {
        return new TradeApprovalService.Selection(row.id(),row.digest());
    }

    private Map<UUID,Candidate> verified(ManagementActor actor,Row row,boolean lock) {
        if (row.system()) return Map.of();
        var record=requests.select(actor,row.id(),row.digest(),lock);
        if (!"APPROVED".equals(record.status())) throw SafeFailure.conflict();
        var contents=record.members().isEmpty() ? List.of(record.candidate()) : record.members();
        var items=new HashMap<UUID,Candidate>();
        for (var item : contents) items.put(item.object(),item);
        if (items.size()!=row.entries().size()) throw SafeFailure.conflict();
        return items;
    }
}
