package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Objects;

/** 화면과 엑셀의 계획 점검 입력이다. 긴급 차단과 실제 실행 상태는 입력받지 않는다. */
record MaintenanceDraft(ControlTargets selection,LocalDateTime start,LocalDateTime end,String zone,
                        String reason,ControlResponse response) {
    MaintenanceDraft {
        if (selection==null) throw SafeFailure.invalid("targets","통제 대상을 선택하세요.");
        if (response==null) throw SafeFailure.invalid("response","응답 방식을 선택하세요.");
        var input=InputDocument.of(Map.of("reason",Objects.toString(reason,"")));
        reason=input.text("reason",500);
        input.finish();
    }

    /** 화면에 제공하는 검증 결과다. 조회자가 보지 못하는 거래의 ID와 건수는 포함하지 않는다. */
    record Preview(MaintenanceWindow period,ControlTargetCatalog.Impact impact) {}

    /** 검증·저장 시점마다 운영 세대·시각·실효 권한을 다시 읽은 뒤 호출한다. */
    Preview validate(ConfigurationSnapshot base,ManagementActor actor,Instant now) {
        var edit=actor.scope("service-controls:view").intersect(actor.scope("service-controls:edit"));
        if (!edit.present()) throw SafeFailure.forbidden();
        var codes=base.part(CodeBook.class);
        if (!codes.codes("CONTROL_TARGET").contains(selection.kind().name()))
            throw SafeFailure.invalid("targets","활성 통제 대상 유형을 선택하세요.");
        if (zone==null || !codes.codes("TIME_ZONE").contains(zone))
            throw SafeFailure.invalid("zone","사용 가능한 시간대를 선택하세요.");
        var period=MaintenanceWindow.planned(start,end,codes.name("TIME_ZONE",zone),now);
        response.validate(codes);
        return new Preview(period,new ControlTargetCatalog(base,actor).inspect(selection,edit));
    }

    /** 사유와 응답 본문은 감사 전용 필드 외의 로그에 기록하지 않는다. */
    @Override public String toString() { return "계획 점검"; }
}
