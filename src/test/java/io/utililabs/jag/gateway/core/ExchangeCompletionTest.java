package io.utililabs.jag.gateway.core;

import io.utililabs.jag.adapter.HttpChannels;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.shared.TransactionContext;
import io.utililabs.jag.transaction.DispatchLedger;
import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 수신 필터 중단과 정상 쓰기가 같은 마감 경계에 도달해도 저장·반납은 한 번뿐이다. */
class ExchangeCompletionTest {
    @Test
    void rejectionAndCleanupRemainSingle() throws IOException {
        try (var channels = new HttpChannels(1)) {
            var ledger = new Capture();
            var engine = new DefaultExchangeEngine(new LocalNode(), "TEST", ledger, channels, new BodyBudget(8192));
            var first = ledger.context();
            assertEquals(404, engine.reject(first, 404, "ROUTE_NOT_FOUND").status());
            engine.complete(first, true);
            engine.complete(first, false);
            assertEquals(1, ledger.settlements);
            assertEquals(1, ledger.responses);
            assertEquals(1, ledger.releases);
            var second = ledger.context();
            engine.complete(second, false);
            engine.complete(second, true);
            assertEquals(500, ledger.last.status());
            assertNull(ledger.last.responseCompletedAt());
            assertEquals(2, ledger.settlements);
            assertEquals(1, ledger.responses);
            assertEquals(2, ledger.releases);
            ledger.fail = true;
            var third = ledger.context();
            assertEquals(503, engine.reject(third, 403, "FORBIDDEN").status());
            engine.complete(third, true);
            assertEquals(3, ledger.settlements);
            assertEquals(1, ledger.responses);
            assertEquals(3, ledger.releases);
        }
    }

    /** 마감 계약만 관찰하는 시험 대역이다. 실제 내구성은 저널 통합 시험에서 확인한다. */
    private static final class Capture implements DispatchLedger {
        int settlements;
        int responses;
        int releases;
        boolean fail;
        Result last;

        ExchangeContext context() {
            var id = UUID.randomUUID();
            var receipt = new Receipt(id, id.toString(), Instant.now(), "GET", "TEST", UUID.randomUUID(), 1, null);
            return new ExchangeContext(reserve(), System.nanoTime(), ConfigurationSnapshot.EMPTY, null, receipt,
                    TransactionContext.received(receipt.correlation(), "test1"));
        }

        @Override
        public Reservation reserve() {
            return new Reservation() {
                @Override public boolean admit() { return fail("거절 요청의 정상 마감 예약"); }
                @Override public void close() { releases++; }
            };
        }
        @Override public void confirm(Receipt receipt, Attempt attempt, long nanos) { fail("거절 요청의 송신"); }

        @Override
        public void settle(Receipt receipt, Attempt attempt, Result result, long nanos) throws IOException {
            settlements++;
            if (fail) throw new IOException("기록 장애");
            last = result;
        }

        @Override
        public void delivered(Receipt receipt, Attempt attempt, Result result, long nanos) {
            assertEquals(last.completedAt(), result.completedAt());
            assertNotNull(result.elapsedMillis());
            responses++;
        }
    }
}
