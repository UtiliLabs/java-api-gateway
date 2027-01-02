package io.utililabs.jag.transaction.journal;

import io.utililabs.jag.transaction.DispatchLedger.Reservation;
import java.util.ArrayList;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 수신과 정상 송신의 독립 상한 및 디스크 표본 경계를 확인한다. */
class JournalCapacityTest {
    @Test
    void handingOffFreesOnlyTheRejectionSlot() {
        var capacity = new JournalCapacity(1);
        capacity.refresh(capacity.sampleStart(), 1L << 30);
        var receipts = new ArrayList<Reservation>();
        for (int i = 0; i < JournalCapacity.REJECTIONS; i++) receipts.add(capacity.reserve());
        assertNull(capacity.reserve());
        var normal = receipts.getFirst();
        assertTrue(normal.admit());
        assertFalse(receipts.getLast().admit());
        try (var extra = capacity.reserve()) {
            assertNotNull(extra);
            assertNull(capacity.reserve());
            normal.close();
            normal.close();
            assertTrue(extra.admit());
            assertFalse(normal.admit());
        }
        receipts.forEach(value -> value.close());
    }

    @Test
    void diskSampleMustIncludeNewAndStillActiveReservations() {
        var capacity = new JournalCapacity(2);
        long bytes = 3L * JournalRecord.MAX_BYTES;
        assertNull(capacity.reserve());
        assertTrue(capacity.refresh(capacity.sampleStart(), bytes));
        long start = capacity.sampleStart();
        try (var active = capacity.reserve()) {
            assertTrue(active.admit());
            assertFalse(capacity.refresh(start, bytes));
            assertNull(capacity.reserve());
        }
        assertFalse(capacity.refresh(start, bytes));
        assertTrue(capacity.refresh(capacity.sampleStart(), bytes));
        capacity.block();
        assertNull(capacity.reserve());
    }
}
