package io.utililabs.jag.operations.control;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.operations.control.MaintenanceSchedule.Status;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/** 계획 점검의 예약 당시 대상과 변경 번호로만 취소한다. 같은 이름의 새 설정과 긴급 차단은 건드리지 않는다. */
final class MaintenanceCancellation {
    private final ManagementGuard guard;
    private final MaintenancePreview preview;
    private final MaintenanceSchedule schedule;
    private final AdministrationAudit audit;

    MaintenanceCancellation(ManagementGuard guard,MaintenancePreview preview,MaintenanceSchedule schedule,AdministrationAudit audit) {
        this.guard=guard;
        this.preview=preview;
        this.schedule=schedule;
        this.audit=audit;
    }

    /** 확인 화면의 변경 번호가 바뀌면 새로 조회해야 한다. */
    record Request(long revision,String reason,char[] password) {
        @Override public String toString() { return "점검 예약 취소"; }
    }

    MaintenanceSchedule.Detail inspect(UUID group) {
        return guard.readScoped("service-controls:view",actor->schedule.detail(actor,group));
    }

    Status cancel(UUID group,Request request) {
        return guard.confirmedObject("service-controls:operate",request.password(),actor->{
            var input=InputDocument.of(Map.of("reason",Objects.toString(request.reason(),"")));
            var reason=input.text("reason",500);
            input.finish();
            preview.lockEnvironment(actor);
            var current=schedule.load(actor,group,true,"service-controls:operate");
            if (!current.pending() || current.revision()!=request.revision())
                throw SafeFailure.conflict();
            schedule.retire(actor,current);
            audit.record(actor,AuditEntry.of(AuditAction.OPERATE,"service-controls",group,group.toString())
                    .reason(reason).summary("계획 점검 예약 취소"));
            return new Status(group,current.revision()+1,"CANCELED",current.period(),current.selection(),current.beforeStart());
        });
    }
}
