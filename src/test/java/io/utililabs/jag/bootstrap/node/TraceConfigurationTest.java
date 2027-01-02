package io.utililabs.jag.bootstrap.node;

import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.spi.LoggingEvent;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.logconfig.TraceFieldConverter;
import io.utililabs.jag.shared.TransactionContext;
import io.utililabs.jag.shared.TransactionIdGenerator;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;

import static org.junit.jupiter.api.Assertions.*;

/** 실행기 문맥 복구와 시스템 사건 로그의 무입출력 채번을 확인한다. */
class TraceConfigurationTest {
    @Test
    void capturedFieldsAreRestoredAfterTask() {
        var decorator = new TraceConfiguration().transactionTaskDecorator();
        Runnable task;
        try (var _ = new TransactionContext("TX1", "EX1", "RUN", "P", "O", "J1", "R", "F").attach()) {
            task = decorator.decorate(() -> {
                assertEquals("TX1", MDC.get("TX"));
                assertEquals("R", MDC.get("REC"));
                assertEquals("F", MDC.get("FILE"));
                assertEquals("EX1", MDC.get("EXT"));
            });
        }
        try (var _ = TransactionContext.received("TX2", "J2").attach()) {
            task.run();
            assertEquals("TX2", MDC.get("TX"));
            assertNull(MDC.get("REC"));
            assertNull(MDC.get("EXT"));
        }
    }

    @Test
    void eventAndTransactionUseSameSequenceWithoutReservingOnLogThread() {
        var converter = new TraceFieldConverter();
        var context = new LoggerContext();
        converter.setContext(context);
        var event = new LoggingEvent();
        event.setMDCPropertyMap(Map.of());
        assertEquals("ID_STATE=UNREGISTERED", converter.convert(event));
        var node = new LocalNode();
        context.putObject(TraceFieldConverter.NODE, node);
        var now = new AtomicLong(1000);
        var ids = new TransactionIdGenerator("000001", 1, ZoneOffset.UTC, 1000, now::get, n -> n);
        node.join(new NodeIdentity(UUID.randomUUID(), "J1", UUID.randomUUID(), 1), ids);
        assertEquals("INST=J1 EVT=EVT-19700101000001000-000001-10000", converter.convert(event));
        assertEquals("19700101000001000-000001-10001", ids.next());
        now.incrementAndGet();
        assertEquals("INST=J1 ID_STATE=RESERVATION_EXHAUSTED", converter.convert(event));
        var linked = new LoggingEvent();
        linked.setMDCPropertyMap(Map.of("TX", "T", "INST", "J1", "EXT", "x\nTX=y"));
        assertEquals("TX=T INST=J1 EXT=x\\u000aTX\\u003dy", converter.convert(linked));
    }
}
