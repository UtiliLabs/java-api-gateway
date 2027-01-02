package io.utililabs.jag.transaction.journal;

import org.jspecify.annotations.NonNull;
import jakarta.jms.BytesMessage;
import jakarta.jms.Connection;
import jakarta.jms.ConnectionFactory;
import jakarta.jms.JMSException;
import jakarta.jms.Message;
import jakarta.jms.MessageConsumer;
import java.sql.SQLException;
import jakarta.jms.Session;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.transaction.CannotCreateTransactionException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** 전용 플랫폼 스레드 한 개에서만 JMS 트랜잭션을 사용한다. DB 확정 이후에만 수신을 확인한다. */
public final class JournalLoader implements SmartLifecycle {
    // 불변 역직렬화기를 공유해 레코드마다 타입 분석기와 설정을 재생성하지 않는다.
    private static final tools.jackson.databind.ObjectReader RECORD_READER =
            JsonMapper.shared().readerFor(JournalRecord.class);
    private static final Logger LOG = LoggerFactory.getLogger(JournalLoader.class);
    private static final int MAX_ROWS = 128;
    private static final int MAX_RECORD = JournalRecord.MAX_BYTES;
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private final ConnectionFactory factory;
    private final JournalStore store;
    private final JournalRecovery recovery;
    private volatile boolean running;
    private Thread worker;

    /** 송신 풀과 다른 연결을 사용한다. 소비 세션이 느려져도 저널 송신 세션을 점유하지 않는다. */
    public JournalLoader(ConnectionFactory factory, JournalStore store, JournalRecovery recovery) {
        this.recovery = recovery;
        this.factory = factory;
        this.store = store;
    }

    @Override
    public void start() {
        if (running) return;
        running = true;
        worker = Thread.ofPlatform().name("jag-journal-loader").start(this::run);
    }

    private void run() {
        while (running) {
            try (var connection = factory.createConnection()) {
                drain(connection);
            } catch (JMSException | RuntimeException failure) {
                if (!running) return;
                LOG.error("저널 적재 연결 재시도 {}", failure.getClass().getSimpleName());
                java.util.concurrent.locks.LockSupport.parkNanos(1_000_000_000L);
            }
        }
    }

    private void drain(Connection connection) throws JMSException {
        try (var session = connection.createSession(Session.SESSION_TRANSACTED);
             var consumer = session.createConsumer(session.createQueue(JournalServerConfig.MAIN));
             var hold = session.createProducer(session.createQueue(JournalServerConfig.HOLD))) {
            connection.start();
            while (running) {
                recovery.mark(session);
                recovery.reconcile();
                Message first = consumer.receive(250);
                if (first == null) continue;
                boolean isolated = first.getIntProperty("JMSXDeliveryCount") > 3;
                try {
                    var records = collect(first, consumer, isolated);
                    if (!records.isEmpty()) store.load(records);
                } catch (InvalidRecord | DataIntegrityViolationException permanent) {
                    if (isolated) isolate(session, hold, first, failureType(permanent));
                    else session.rollback();
                    continue;
                } catch (JournalStore.MissingDispatch pending) {
                    // 다른 거래까지 보류하지 않도록 단건으로 재현된 경우에만 선행 보류를 대조한다.
                    if (isolated && predecessorHeld(session, first)) isolate(session, hold, first, "PREDECESSOR_HELD");
                    else session.rollback();
                    continue;
                } catch (RuntimeException retry) {
                    // 잠금 경합·선행 기록 지연·DB 단절은 영구 오류로 바꾸지 않는다.
                    session.rollback();
                    LOG.warn("저널 적재 지연 {}", retry.getClass().getSimpleName());
                    if (connectionFailure(retry)) {
                        awaitDatabase();
                        recovery.databaseRecovered();
                    }
                    continue;
                }
                // 여기서 연결이 끊겨도 같은 메시지 ID와 기록 순번이 다시 들어와 DB에서 중복을 걸러낸다.
                session.commit();
            }
        }
    }

    private static void isolate(Session session, jakarta.jms.MessageProducer hold, Message first, String code)
            throws JMSException {
        if (first instanceof BytesMessage bytes) bytes.reset();
        hold.send(first);
        session.commit();
        LOG.error("JOURNAL_LOAD_HELD node={} boot={} seq={} type={}",
                first.getStringProperty("node_id"), first.getStringProperty("boot_id"),
                first.getStringProperty("record_seq"), code);
    }

    private static boolean predecessorHeld(Session session, Message first) throws JMSException {
        // 이미 봉투와 대조한 UUID를 타입으로 다시 제한한 뒤 조회한다. 응답은 송신 확정과 결과 모두에 의존한다.
        var id = java.util.UUID.fromString(first.getStringProperty("tx_id"));
        var boot = java.util.UUID.fromString(first.getStringProperty("boot_id"));
        String types = "DELIVERED".equals(first.getStringProperty("record_type"))
                ? "('CONFIRM','REJECT','SETTLE')" : "('CONFIRM')";
        String selector = "tx_id = '" + id + "' AND boot_id = '" + boot + "' AND record_type IN " + types;
        try (var browser = session.createBrowser(session.createQueue(JournalServerConfig.HOLD), selector)) {
            return browser.getEnumeration().hasMoreElements();
        }
    }

    // 연결 장애 후에는 재전달 횟수가 늘지 않도록 소비를 멈추고 DB만 점검한다.
    private void awaitDatabase() {
        int delay = 1;
        while (running) {
            java.util.concurrent.locks.LockSupport.parkNanos(java.util.concurrent.TimeUnit.SECONDS.toNanos(delay));
            if (!running || store.reachable()) return;
            delay = Math.min(60, delay * 2);
        }
    }

    private static String failureType(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && sql.getSQLState() != null) return sql.getSQLState();
        }
        return failure.getClass().getSimpleName();
    }

    private static boolean connectionFailure(RuntimeException failure) {
        var state = failureType(failure);
        return failure instanceof DataAccessResourceFailureException || failure instanceof CannotCreateTransactionException
                || state.startsWith("08") || state.startsWith("57P") || state.startsWith("53");
    }

    private List<@NonNull JournalRecord> collect(Message first, MessageConsumer consumer, boolean isolated) throws JMSException {
        var records = new ArrayList<@NonNull JournalRecord>();
        long bytes = 0;
        long start = System.nanoTime();
        for (Message current = first; current != null; current = consumer.receiveNoWait()) {
            if (recovery.marker(current)) break;
            records.add(decode(current));
            long length = ((BytesMessage) current).getBodyLength();
            bytes += length;
            if (isolated || records.size() >= MAX_ROWS || bytes + MAX_RECORD > MAX_BYTES
                    || System.nanoTime() - start >= 5_000_000L) break;
        }
        return records;
    }

    /** 운영 적재와 격리본 복구에서 봉투와 본문의 소유권을 동일하게 검사한다. */
    static @NonNull JournalRecord decode(Message current) throws JMSException {
        if (!(current instanceof BytesMessage message) || message.getBodyLength() > MAX_RECORD) throw new InvalidRecord();
        int length = (int) message.getBodyLength();
        byte[] data = new byte[length];
        if (length == 0 || message.readBytes(data) != length) throw new InvalidRecord();
        try {
            JournalRecord record = RECORD_READER.readValue(data);
            if (record == null || !Long.valueOf(record.sequence()).equals(message.getObjectProperty("record_seq"))
                    || !record.kind().name().equals(message.getObjectProperty("record_type"))
                    || !Long.valueOf(record.receipt().receivedAt().toEpochMilli()).equals(message.getObjectProperty("received_at"))
                    || !record.nodeId().toString().equals(message.getStringProperty("node_id"))
                    || !record.bootId().toString().equals(message.getStringProperty("boot_id"))
                    || !record.receipt().txId().toString().equals(message.getStringProperty("tx_id"))) throw new InvalidRecord();
            return record;
        } catch (JacksonException malformed) {
            throw new InvalidRecord();
        }
    }

    @Override
    public void stop() {
        running = false;
        if (worker == null) return;
        java.util.concurrent.locks.LockSupport.unpark(worker);
        try {
            if (!worker.join(java.time.Duration.ofSeconds(15))) worker.interrupt();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    /** 설정을 열기 전에 소비를 시작하고 신규 유입이 끝난 뒤 정지한다. */
    @Override
    public int getPhase() {
        return -1500;
    }

    /** 파싱할 수 없는 원본은 예외 메시지에 포함하지 않는다. */
    private static final class InvalidRecord extends RuntimeException {
        @java.io.Serial private static final long serialVersionUID = 1L;
    }
}
