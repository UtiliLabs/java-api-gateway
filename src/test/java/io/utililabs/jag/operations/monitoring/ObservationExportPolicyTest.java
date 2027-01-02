package io.utililabs.jag.operations.monitoring;

import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.operations.ObservationWindow;
import io.utililabs.jag.shared.SafeFailure;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 시간·셀 수·동일 소유자 판정과 실시간 수집 해상도를 대조한다. */
class ObservationExportPolicyTest {
    private final Instant start = Instant.parse("2027-01-01T00:00:00Z");
    private final ObservationExportPolicy policy = new ObservationExportPolicy(new CodeBook(Map.of(
            "DASHBOARD_POLICY",CodeBook.Group.of(List.<CodeBook.Code>of(
            new CodeBook.Code("EXPORT_MULTI_MINUTES","60",true),
            new CodeBook.Code("EXPORT_SINGLE_MINUTES","1440",true),
            new CodeBook.Code("HISTORY_MINUTES","1440",true),
            new CodeBook.Code("EXPORT_CELLS","500000",true))))));

    @Test
    void ownerLimitAndSheetSize() {
        var end = start.plusSeconds(86400);
        assertEquals(17280,policy.check(start,end,List.of("A","A"),3));
        assertEquals(720,policy.check(start,start.plusSeconds(3600),List.of("A","B"),3));
        assertThrows(SafeFailure.class,() -> policy.check(start,end,List.of("A","B"),3));
        assertThrows(SafeFailure.class,() -> policy.check(start,end,List.of(),3));
        assertThrows(SafeFailure.class,() -> policy.check(start,end.plusNanos(1),List.of("A"),3));
        assertThrows(SafeFailure.class,() -> policy.check(start,end,java.util.Collections.nCopies(10,"A"),3));
    }

    @Test
    void completeSamplesOnly() {
        assertEquals(1,policy.check(start.plusMillis(1),start.plusSeconds(14),List.of("A"),1));
        assertArrayEquals(new int[]{60,120,360,720},java.util.Arrays.stream(ObservationWindow.values())
                .mapToInt(value -> value.count()).toArray());
        for (var window : ObservationWindow.values()) assertEquals(5,window.seconds());
    }
}
