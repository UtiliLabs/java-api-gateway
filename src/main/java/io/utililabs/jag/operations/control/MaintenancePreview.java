package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.operations.control.MaintenanceSchedule.Previous;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import java.time.OffsetDateTime;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 검증 시각은 관리 DB에서 읽고 동일 환경·로그인·운영 세대에만 확인 결과를 사용한다. */
final class MaintenancePreview {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final JdbcClient db;

    private final MaintenanceSchedule schedule;

    MaintenancePreview(ManagementGuard guard,ConfigurationAuthority authority,JdbcClient db,MaintenanceSchedule schedule) {
        this.schedule=schedule;
        this.guard=guard;
        this.authority=authority;
        this.db=db;
    }

    /** 검증 식별자는 자격 증명이 아니다. 실제 저장 권한은 매 요청마다 다시 확인한다. */
    record Result(MaintenanceDraft.Preview preview,boolean overlapping,String validationId) {}

    Result inspect(MaintenanceDraft draft) {
        return guard.readScoped("service-controls:edit",actor->inspect(actor,draft,null));
    }

    Result replacement(Previous previous,MaintenanceDraft draft) {
        return guard.readScoped("service-controls:edit",actor->{
            if (draft==null) throw SafeFailure.invalid("draft","점검 설정을 입력하세요.");
            previous.verify(schedule.load(actor,previous.group(),false,"service-controls:edit"),draft.selection());
            return inspect(actor,draft,previous);
        });
    }

    Result confirm(ManagementActor actor,MaintenanceDraft draft,String validationId,Previous previous) {
        if (validationId==null || validationId.length()!=64) throw SafeFailure.conflict();
        lockEnvironment(actor);
        var current=previous==null ? null : schedule.load(actor,previous.group(),true,"service-controls:edit");
        if (previous!=null) previous.verify(current,draft.selection());
        var checked=inspect(actor,draft,previous);
        if (!checked.validationId().equals(validationId)) throw SafeFailure.conflict();
        // 뒤따르는 시스템 결정·신규 예약·감사 중 하나라도 실패하면 기존 예약 취소도 롤백된다.
        if (current!=null) schedule.retire(actor,current);
        return checked;
    }

    void lockEnvironment(ManagementActor actor) {
        // 예약·취소가 같은 환경에서 동시에 다른 중첩 결과를 확정하지 않도록 활성 세대 행을 먼저 잠근다.
        db.sql("SELECT generation FROM active_release WHERE environment=:env FOR UPDATE")
                .param("env",actor.environment()).query(Long.class).single();
    }

    Result stored(ManagementActor actor,MaintenanceDraft draft,java.util.UUID group,java.util.UUID version) {
        return inspect(actor,draft,null,group+"/"+version+"/");
    }

    private Result inspect(ManagementActor actor,MaintenanceDraft draft,Previous previous) {
        return inspect(actor,draft,previous,"");
    }

    private Result inspect(ManagementActor actor,MaintenanceDraft draft,Previous previous,String source) {
        var base=authority.operating(actor);
        var now=db.sql("SELECT clock_timestamp()").query(OffsetDateTime.class).single().toInstant();
        var preview=draft.validate(base,actor,now);
        var overlap=ControlInspection.overlap(db,actor,draft.selection().kind(),preview.period().start(),
                preview.period().end(),ControlOverlap.candidates(base,draft.selection()),previous==null ? null : previous.group());
        var evidence=previous==null ? overlap : previous.group()+"/"+previous.revision()+"/"+overlap;
        return new Result(preview,!overlap.isEmpty(),ControlInspection.binding(actor,"PLANNED",draft,preview,source+evidence));
    }

}
