package io.utililabs.jag.approval.request;

import io.utililabs.jag.shared.SafeFailure;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 서버의 기본 시간대와 무관하게 선택한 현지 시각이 한 시점으로 정해져야 한다. */
class PendingScheduleTest {
    @Test
    void selectedZoneAndDaylightSavingTransitions() {
        var local=LocalDateTime.of(2027,1,2,11,30);
        assertEquals(local.atOffset(ZoneOffset.ofHours(9)),PendingDeploymentService.execution(local,"Asia/Seoul"));
        assertEquals(local.atOffset(ZoneOffset.UTC),PendingDeploymentService.execution(local,"UTC"));
        assertThrows(SafeFailure.class,()->PendingDeploymentService.execution(local,"Invalid/Zone"));
        for (var time:List.of("2026-03-08T02:30","2026-11-01T01:30"))
            assertThrows(SafeFailure.class,()->PendingDeploymentService.execution(LocalDateTime.parse(time),"America/New_York"));
    }
}
