package io.utililabs.jag.operations.control;

import io.utililabs.jag.shared.SafeFailure;
import java.time.Instant;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 시간대 경계를 넘어선 점검 중첩과 미시작 예약의 분 단위 계약을 검증한다. */
class MaintenanceWindowTest {
    private final Instant now=Instant.parse("2027-01-01T00:00:00Z");
    private final LocalDateTime start=LocalDateTime.parse("2027-01-02T09:00");

    @Test
    void compareInstantsAcrossZones() {
        var window=MaintenanceWindow.planned(start,start.plusHours(1),"Asia/Seoul",now);
        var next=start.minusHours(8);
        assertFalse(window.overlaps(MaintenanceWindow.planned(next,next.plusHours(1),"UTC",now)));
        assertTrue(window.overlaps(MaintenanceWindow.planned(next.minusMinutes(1),next.plusHours(1),"UTC",now)));
    }

    @Test
    void rejectExpiredAmbiguousAndTruncatedWindows() {
        var repeated=LocalDateTime.parse("2027-11-07T01:30");
        assertThrows(SafeFailure.class,()->MaintenanceWindow.planned(repeated,repeated.plusHours(2),"America/New_York",now));
        assertThrows(SafeFailure.class,()->MaintenanceWindow.planned(start,start,"UTC",now));
        assertThrows(SafeFailure.class,()->MaintenanceWindow.planned(start,start.plusSeconds(1),"UTC",now));
        assertThrows(SafeFailure.class,()->MaintenanceWindow.planned(start,start.plusHours(1),"UTC",now.plusSeconds(172800)));
    }
}
