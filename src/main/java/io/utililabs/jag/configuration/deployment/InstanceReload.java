package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.shared.*;
import java.util.*;

/** 현재 운영 중인 설정만 한 인스턴스에 다시 전달한다. 신청·승인·새 세대 전환은 이 경로를 통하지 않는다. */
public final class InstanceReload {
    private final ManagementGuard guard;
    private final InstanceStatusQuery instances;
    private final ReleaseStore releases;
    private final ActivationCoordinator coordinator;
    private final AdministrationAudit audit;

    /** 인스턴스 조회와 운영 버전 잠금을 동일한 관리 트랜잭션에서 처리한다. */
    public InstanceReload(ManagementGuard guard,InstanceStatusQuery instances,ReleaseStore releases,
                          ActivationCoordinator coordinator,AdministrationAudit audit) {
        this.guard=guard;
        this.instances=instances;
        this.releases=releases;
        this.coordinator=coordinator;
        this.audit=audit;
    }

    /** 확인한 대상과 그 기동의 마지막 관측값이다. */
    public record Command(InstanceStatusQuery.Evidence expected,String reason,String menu) {}
    /** 작업 ID는 접수 증거이며 해당 기동의 확인 전까지 성공으로 표시하지 않는다. */
    public record Receipt(UUID deployment) {}

    /** 관리 잠금 아래에서 대상·권한·세대·기동을 재확인하고 새 작업과 감사를 함께 남긴다. */
    public Receipt request(String name,Command command) {
        return guard.changeObject("instances:resync",actor->{
            if (command==null || command.expected()==null) throw SafeFailure.conflict();
            var input=InputDocument.of(Map.of("reason",Objects.toString(command.reason(),"")));
            var reason=input.text("reason",500);
            input.finish();
            var active=releases.lock(actor.environment());
            var expected=command.expected();
            if (active.generation()!=expected.generation()) throw SafeFailure.conflict();
            var node=instances.requireTarget(actor,name,expected,command.menu());
            // 노드 식별자와 메뉴는 작업 표시용이다. 설정 객체와 참조 테이블은 전혀 변경하지 않는다.
            var target=new DeploymentPlan.Change(node,null,null,name,name,Objects.requireNonNullElse(command.menu(),"instances"),true);
            var plan=new DeploymentPlan(DeploymentPlan.Cause.NODE_RESYNC,reason,List.<DeploymentPlan.Change>of(target),
                    active.release(),active.generation()-1,active.release());
            var job=coordinator.retry(actor.environment(),actor.userId(),null,plan,
                    HexFormat.of().parseHex(expected.digest()),List.<DeploymentLedger.Target>of(new DeploymentLedger.Target(node,expected.boot(),name)));
            audit.record(actor,AuditEntry.of(AuditAction.OPERATE,"instances",node,name).reason(reason)
                    .linked(null,null,job).summary("운영 설정 "+active.generation()+"세대 재적재 요청 · "+target.menu()));
            return new Receipt(job);
        });
    }
}
