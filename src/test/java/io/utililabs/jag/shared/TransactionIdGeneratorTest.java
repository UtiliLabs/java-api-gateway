package io.utililabs.jag.shared;

import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;

import static org.junit.jupiter.api.Assertions.*;

/** 시계 역행과 동시 채번에서도 예약한 범위만 쓰고 로그 문맥을 복구하는지 확인한다. */
class TransactionIdGeneratorTest {
    @Test
    void rolloverAndRollback() {
        var clock = new AtomicLong(1000);
        var generator = new TransactionIdGenerator("NODE01", 12, ZoneOffset.UTC, 1000, clock::get, n -> n);
        assertEquals("19700101000001000-NODE01-20000", generator.next());
        clock.set(900);
        for (int i = 1; i < 10_000; i++) generator.next();
        assertEquals("EVT-19700101000001001-NODE01-20000", generator.event());
        assertThrows(IllegalStateException.class,
                () -> new TransactionIdGenerator("NODE01", 0, ZoneOffset.UTC, 1000, clock::get, n -> n - 1));
    }

    @Test
    void uniqueAcrossThreads() throws Exception {
        var generator = new TransactionIdGenerator("NODE01", 0, ZoneOffset.UTC, 1000, () -> 1000, n -> n + 60_000);
        var ids = ConcurrentHashMap.<String>newKeySet();
        try (var workers = Executors.newVirtualThreadPerTaskExecutor()) {
            var tasks = new ArrayList<Future<?>>();
            for (int thread = 0; thread < 8; thread++) {
                tasks.add(workers.submit(() -> {
                    for (int i = 0; i < 2500; i++) ids.add(generator.next());
                }));
            }
            for (var task : tasks) task.get();
        }
        assertEquals(20_000, ids.size());
    }

    @Test
    void restoreContextEvenAfterFailure() {
        var parent = TransactionContext.received("outer", "NODE01").external("source");
        var child = TransactionContext.received("inner", "NODE02");
        var before = MDC.getCopyOfContextMap();
        try (var scope = parent.attach()) {
            Runnable task = child.wrap((Runnable) () -> {
                assertEquals("inner", MDC.get("TX"));
                assertEquals("NODE02", MDC.get("INST"));
                assertNull(MDC.get("EXT"));
                throw new IllegalStateException();
            });
            assertThrows(IllegalStateException.class, task::run);
            assertEquals("outer", MDC.get("TX"));
            assertEquals("source", MDC.get("EXT"));
        }
        assertEquals(before, MDC.getCopyOfContextMap());
    }
}
