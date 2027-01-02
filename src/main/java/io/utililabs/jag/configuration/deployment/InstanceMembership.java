package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.shared.*;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 철거한 서버의 관리 범위만 바꾼다. 등록·채번·통신 설정과 과거 작업 증거를 삭제하지 않는다. */
public final class InstanceMembership {
    private final JdbcClient db;
    private final ManagementGuard guard;
    private final ReleaseStore releases;
    private final InstanceStatusQuery instances;
    private final AdministrationAudit audit;

    /** 운영 세대와 대상 기동을 순서대로 잠그고 감사와 변경을 같은 트랜잭션에서 처리한다. */
    public InstanceMembership(JdbcClient db,ManagementGuard guard,ReleaseStore releases,
                              InstanceStatusQuery instances,AdministrationAudit audit) {
        this.db=db;
        this.guard=guard;
        this.releases=releases;
        this.instances=instances;
        this.audit=audit;
    }

    /** 사용자가 확인한 기동과 최종 보고 시각이다. 상태가 바뀐 경우 재확인이 필요하다. */
    public record Command(UUID boot,Instant heartbeat,Boolean managed,Boolean retired,String reason) {}

    /** 운영 권한과 실서버 중지 확인을 요구한다. 복원은 서버를 기동하거나 임대를 연장하지 않는다. */
    public boolean change(String name,Command command) {
        return guard.changeObject("instances:operate",actor->{
            if (command==null || command.managed()==null || !command.managed() && !Boolean.TRUE.equals(command.retired()))
                throw SafeFailure.invalid("retired","실제 서버 중지와 철거 여부를 확인하세요.");
            var fields=InputDocument.of(Map.of("reason",Objects.toString(command.reason(),"")));
            var reason=fields.text("reason",500);
            fields.finish();
            releases.lock(actor.environment());
            var id=instances.requireMembership(actor,name,command);
            if (db.sql("""
                    UPDATE node_instance SET state=:state,ready=false
                     WHERE node_id=:id AND environment=:env AND (lease_until IS NULL OR lease_until<=clock_timestamp())
                       AND boot_id IS NOT DISTINCT FROM :boot AND (state='EXCLUDED')=:managed
                    """).param("state",command.managed()?"OFFLINE":"EXCLUDED").param("id",id)
                    .param("env",actor.environment()).param("boot",command.boot(),java.sql.Types.OTHER)
                    .param("managed",command.managed()).update()!=1) throw SafeFailure.conflict();
            audit.record(actor,AuditEntry.of(AuditAction.OPERATE,"instances",id,name).reason(reason)
                    .summary(command.managed()?"관리 대상 복원":"철거 서버 관리 대상 제외"));
            return command.managed();
        });
    }
}
