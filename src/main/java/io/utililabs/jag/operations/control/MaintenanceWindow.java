package io.utililabs.jag.operations.control;

import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.ScheduledTime;
import java.time.Instant;
import java.time.LocalDateTime;

/** 계획 점검 구간은 시작을 포함하고 종료를 제외한다. 저장·승인 시각은 관리 DB 기준이다. */
record MaintenanceWindow(Instant start,Instant end,String zone) {
    MaintenanceWindow {
        if (start==null || end==null || zone==null || zone.isBlank() || !start.isBefore(end))
            throw SafeFailure.invalid("end","점검 종료는 시작보다 늦어야 합니다.");
    }

    /** 운영자 입력을 분 단위로 검증한다. 초 이하를 버려 임의로 차단 시간을 늘리지 않는다. */
    static MaintenanceWindow planned(LocalDateTime start,LocalDateTime end,String zone,Instant now) {
        var window=new MaintenanceWindow(minute(start,zone,"start"),minute(end,zone,"end"),zone);
        if (!window.start.isAfter(now)) throw SafeFailure.invalid("start","점검 시작은 현재보다 늦어야 합니다.");
        return window;
    }

    private static Instant minute(LocalDateTime local,String zone,String field) {
        if (local!=null && (local.getSecond()!=0 || local.getNano()!=0))
            throw SafeFailure.invalid(field,"점검 시각은 분 단위로 입력하세요.");
        return ScheduledTime.resolve(local,zone,field).toInstant();
    }

    /** 직전 점검의 종료와 다음 점검의 시작이 같으면 중첩이 아니다. */
    boolean overlaps(MaintenanceWindow other) {
        return start.isBefore(other.end) && other.start.isBefore(end);
    }
}
