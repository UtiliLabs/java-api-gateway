package io.utililabs.jag.shared;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Set;

/** 승인·예약 화면의 현지 시간을 서버 기본 시간대와 무관한 한 시점으로 변환한다. */
public final class ScheduledTime {
    // JVM이 제공하는 지역 이름 집합이다. 화면에서 허용할 시간대는 별도로 공통 코드에서 검증한다.
    private static final Set<String> ZONES=Set.copyOf(ZoneId.getAvailableZoneIds());

    private ScheduledTime() {}

    /** 시간대·일시가 없거나 일광 절약 시간 전환으로 시점을 확정할 수 없으면 해당 필드의 입력 오류를 반환한다. */
    public static OffsetDateTime resolve(LocalDateTime local,String zone,String field) {
        if (local!=null && zone!=null && ZONES.contains(zone)) {
            var offsets=ZoneId.of(zone).getRules().getValidOffsets(local);
            if (offsets.size()==1) return local.atOffset(offsets.getFirst());
        }
        throw SafeFailure.invalid(field,"시간대와 예약 시각을 확인하세요. 중복되거나 존재하지 않는 시각은 예약할 수 없습니다.");
    }
}
