package io.utililabs.jag.transaction.journal;

import static java.util.Objects.requireNonNull;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.NodeReadiness;
import jakarta.jms.DeliveryMode;
import jakarta.jms.JMSException;
import jakarta.jms.Message;
import jakarta.jms.Session;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.apache.activemq.artemis.core.server.embedded.EmbeddedActiveMQ;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** 적재 스레드가 기동 경계를 저널에 남기고 이전 기동의 미종결 거래를 대조한다. 대상 송신 기능은 없다. */
public final class JournalRecovery {
    private static final String CAUSE = "JOURNAL_BOOT";
    private static final Logger LOG = LoggerFactory.getLogger(JournalRecovery.class);
    private final EmbeddedActiveMQ broker;
    private final LocalNode node;
    private final NodeReadiness readiness;
    private final NamedParameterJdbcTemplate db;
    private final TransactionTemplate transaction;
    private final JournalSequenceScan scan;
    private NodeIdentity marked;
    private boolean observed;
    private long next;
    private boolean delayed;

    /** 업무 유입 전에 기동 표시의 영속 저장을 확인한다. 인스턴스 등록은 별도 수명주기를 따른다. */
    public JournalRecovery(EmbeddedActiveMQ broker, LocalNode node, NodeReadiness readiness,
                           NamedParameterJdbcTemplate db, TransactionTemplate template) {
        this.db = db;
        this.scan = new JournalSequenceScan(db);
        this.transaction = new TransactionTemplate(java.util.Objects.requireNonNull(template.getTransactionManager()));
        this.transaction.setTimeout(10);
        this.broker = broker;
        this.node = node;
        this.readiness = readiness;
        readiness.block(CAUSE, "거래 저널 기동 표시를 확인하고 있습니다.");
    }

    /** 소비 트랜잭션이 비어 있을 때만 호출한다. commit 결과가 불명확해 중복된 기동 표시는 같은 신호다. */
    void mark(Session session) throws JMSException {
        if (marked != null || !node.joined()) return;
        var owner = node.identity();
        try (var producer = session.createProducer(session.createQueue(JournalServerConfig.MAIN))) {
            var marker = session.createMessage();
            marker.setStringProperty("record_type", "BOOT");
            marker.setStringProperty("node_id", owner.id().toString());
            marker.setStringProperty("boot_id", owner.boot().toString());
            marker.setLongProperty("record_seq", 0);
            producer.send(marker, DeliveryMode.PERSISTENT, Message.DEFAULT_PRIORITY, 0);
            session.commit();
            marked = owner;
            readiness.clear(CAUSE);
        }
    }

    static boolean isMarker(Message message) throws JMSException {
        return "BOOT".equals(message.getObjectProperty("record_type"))
                && Long.valueOf(0).equals(message.getObjectProperty("record_seq"))
                && !message.propertyExists("tx_id") && !(message instanceof jakarta.jms.BytesMessage);
    }

    /** 앞선 기동의 표시를 새 기동의 대조 신호로 사용하지 않는다. */
    boolean marker(Message message) throws JMSException {
        if (!isMarker(message)) return false;
        if (marked != null && marked.id().toString().equals(message.getObjectProperty("node_id"))
                && marked.boot().toString().equals(message.getObjectProperty("boot_id"))) observed = true;
        return true;
    }

    /** DB가 복구된 뒤 최초 유휴 시점에 이전 기동의 미종결 증거를 다시 확인한다. */
    void databaseRecovered() {
        delayed = false;
    }

    /** 저널 또는 보류 큐에 미처리 증거가 하나라도 있으면 불명 판정을 미룬다. */
    void reconcile() {
        if (!observed || delayed && System.nanoTime() - next < 0) return;
        delayed = true;
        next = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
        if (!empty(JournalServerConfig.MAIN) || !empty(JournalServerConfig.HOLD)) return;
        int count = quarantine(marked);
        if (count != 0) {
            LOG.warn("이전 회차 거래 결과 불명 격리 node={} count={}", marked.id(), count);
            return;
        }
        // 대조 오류가 적재 중단으로 번지지 않게 유휴 시간에만 한 쪽씩 확인한다.
        try {
            var page = java.util.Objects.requireNonNull(transaction.execute(_ -> scan.read(marked)));
            scan.advance(page);
            if (page.done()) next = System.nanoTime() + TimeUnit.HOURS.toNanos(1);
        } catch (org.springframework.dao.DataAccessException unavailable) {
            next = System.nanoTime() + TimeUnit.MINUTES.toNanos(1);
            LOG.warn("저널 순번 대조 지연 node={}", marked.id());
        }
    }

    /** 현 소유권이 유지되는 동안 이전 회차에서 송신만 확정된 건을 제한된 묶음으로 격리한다. */
    int quarantine(NodeIdentity owner) {
        return java.util.Objects.requireNonNull(transaction.execute(_ -> {
            var params = requireNonNull(java.util.Map.of("node", owner.id(), "boot", owner.boot(), "generation", owner.generation()));
            var locked = db.queryForList("""
                    SELECT node_id FROM node_instance WHERE node_id=:node AND boot_id=:boot
                     AND boot_generation=:generation AND lease_until > clock_timestamp() FOR SHARE
                    """, params, UUID.class);
            if (locked.isEmpty()) throw new IllegalStateException("거래 대조를 위한 인스턴스 소유권을 확인할 수 없습니다.");
            // 기존 결과나 응답 완료 시각을 만들지 않는다. 전송 시도와 거래가 한 번에 격리된다.
            return db.update("""
                    WITH pending AS (
                        SELECT t.tx_id FROM transaction_trace t
                         WHERE t.node_id=:node AND t.boot_id<>:boot AND t.state='PROCESSING'
                           AND t.trigger_type='REQUEST' AND t.processing_mode='SYNC'
                           AND t.completed_at IS NULL AND t.result_loaded_at IS NULL
                           AND EXISTS (SELECT 1 FROM transaction_attempt a
                                        WHERE a.tx_id=t.tx_id AND a.boot_id=t.boot_id AND a.node_id=t.node_id
                                          AND a.dispatch_state='CONFIRMED' AND a.completed_at IS NULL)
                           AND NOT EXISTS (SELECT 1 FROM transaction_attempt a WHERE a.tx_id=t.tx_id
                                            AND (a.completed_at IS NOT NULL OR a.outcome IS NOT NULL))
                         ORDER BY t.received_at, t.tx_id LIMIT 128 FOR UPDATE
                    ), uncertain AS (
                        UPDATE transaction_attempt a SET dispatch_state='UNKNOWN', outcome='UNKNOWN',
                               completed_at=transaction_timestamp()
                          FROM pending p WHERE p.tx_id=a.tx_id AND a.node_id=:node AND a.boot_id<>:boot
                           AND a.dispatch_state='CONFIRMED' AND a.completed_at IS NULL
                        RETURNING a.tx_id
                    )
                    UPDATE transaction_trace SET state='UNKNOWN', error_code='PREVIOUS_BOOT_UNCONFIRMED',
                           completed_at=transaction_timestamp()
                     WHERE tx_id IN (SELECT tx_id FROM uncertain) AND completed_at IS NULL
                    """, params);
        }));
    }

    private boolean empty(String address) {
        var queue = broker.getActiveMQServer().locateQueue(address);
        return queue != null && queue.getMessageCount() == 0 && queue.getScheduledCount() == 0
                && queue.getDeliveringCount() == 0;
    }
}
