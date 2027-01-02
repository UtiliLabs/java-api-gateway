package io.utililabs.jag.transaction;

import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.transaction.journal.JournalHealth;
import io.utililabs.jag.transaction.journal.JournalRecord;
import io.utililabs.jag.transaction.journal.JournalRecord.Kind;
import io.utililabs.jag.transaction.journal.TransactionJournal;
import java.io.IOException;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicLong;

/** 동기 거래의 저널 기록을 조립한다. 같은 기동에서 순번 하나는 메시지 한 건에만 부여한다. */
final class JournalDispatchLedger implements DispatchLedger {
    private final AtomicLong sequence = new AtomicLong();
    private final LocalNode node;
    private final TransactionJournal journal;

    private final JournalHealth health;

    JournalDispatchLedger(LocalNode node, TransactionJournal journal, JournalHealth health) {
        this.health = health;
        this.node = node;
        this.journal = journal;
    }

    @Override
    public Reservation reserve() {
        return health.reserve();
    }

    @Override
    public void confirm(Receipt receipt, Attempt attempt, long remainingNanos) throws IOException {
        append(Kind.CONFIRM, receipt, Objects.requireNonNull(attempt), null, remainingNanos);
    }

    @Override
    public void settle(Receipt receipt, Attempt attempt, Result result, long remainingNanos) throws IOException {
        Kind kind = attempt == null && result.state() == State.REJECTED ? Kind.REJECT : Kind.SETTLE;
        append(kind, receipt, attempt, result, remainingNanos);
    }

    @Override
    public void delivered(Receipt receipt, Attempt attempt, Result result, long remainingNanos) throws IOException {
        append(Kind.DELIVERED, receipt, attempt, result, remainingNanos);
    }

    private void append(Kind kind, Receipt receipt, Attempt attempt, Result result, long remainingNanos) throws IOException {
        var owner = node.identity();
        journal.append(new JournalRecord(1, owner.id(), owner.name(), owner.boot(), sequence.incrementAndGet(),
                kind, receipt, attempt, result), remainingNanos);
    }
}
