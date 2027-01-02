package io.utililabs.jag.transaction.journal;

import io.utililabs.jag.configuration.NodeReadiness;
import jakarta.jms.Connection;
import jakarta.jms.ConnectionFactory;
import jakarta.jms.JMSException;
import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.apache.activemq.artemis.core.remoting.impl.invm.InVMConnectorFactory;
import org.apache.activemq.artemis.jms.client.ActiveMQConnectionFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 업무 송신 확정과 마감은 전용 JMS 세션을 빌려 직접 기록한다.
 * 초기 거절 전용 세션은 업무 폭주로 마감 자원이 소진되지 않도록 한 플랫폼 스레드가 사용한다.
 */
public final class ArtemisJournal implements TransactionJournal, AutoCloseable {
    private static final Logger LOG = LoggerFactory.getLogger(ArtemisJournal.class);
    private static final int SESSIONS = 64;
    private final Connection connection;
    private final NodeReadiness readiness;
    private final ArrayBlockingQueue<JournalSender> normal = new ArrayBlockingQueue<>(SESSIONS);
    private final JournalSender refused;
    private final ThreadPoolExecutor rejections = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS,
            new ArrayBlockingQueue<>(JournalCapacity.REJECTIONS), Thread.ofPlatform().name("jag-journal-reject").factory());

    /** Boot의 내부 연결 하나를 사용한다. 외부 연결·세션 캐시·비동기 송신은 허용하지 않는다. */
    public ArtemisJournal(ConnectionFactory factory, NodeReadiness readiness) throws JMSException {
        this.readiness = readiness;
        connection = localFactory(factory).createConnection();
        try {
            connection.setExceptionListener(problem -> readiness.block("JOURNAL_CONNECTION", "거래 저널에 연결할 수 없습니다."));
            for (int i = 0; i < SESSIONS; i++) normal.add(new JournalSender(connection));
            refused = new JournalSender(connection);
            connection.start();
        } catch (JMSException | RuntimeException failure) {
            connection.close();
            throw failure;
        }
    }

    /** 복구 도구도 내장 연결·모든 내구 확인·세션 예산을 같은 기준으로 맞춘다. */
    static ActiveMQConnectionFactory localFactory(ConnectionFactory factory) {
        if (!(factory instanceof ActiveMQConnectionFactory local) || local.getStaticConnectors() == null
                || local.getStaticConnectors().length != 1 || Arrays.stream(local.getStaticConnectors())
                .anyMatch(c -> !InVMConnectorFactory.class.getName().equals(c.getFactoryClassName()))) {
            throw new IllegalArgumentException("내장 거래 저널의 로컬 연결 설정을 확인하세요.");
        }
        local.setBlockOnDurableSend(true);
        local.setBlockOnAcknowledge(true);
        local.setCallTimeout(5000L);
        local.setConsumerWindowSize(0);
        local.setUseGlobalPools(false);
        local.setThreadPoolMaxSize(8);
        local.setScheduledThreadPoolMaxSize(2);
        return local;
    }

    /** 호출자가 기다리기를 중단해도 대기열에 들어간 필수 기록을 취소하지 않는다. */
    @Override
    public void append(JournalRecord record, long remainingNanos) throws IOException {
        long start = System.nanoTime();
        try {
            if (record.kind() == JournalRecord.Kind.REJECT
                    || record.kind() == JournalRecord.Kind.DELIVERED && record.attempt() == null) {
                rejections.submit(() -> {
                    try {
                        refused.send(record);
                        return null;
                    } catch (JMSException | RuntimeException failure) {
                        throw unavailable(record, "JOURNAL_REJECT_UNKNOWN");
                    }
                }).get(Math.max(0L, remainingNanos), TimeUnit.NANOSECONDS);
            } else {
                var sender = normal.poll(Math.max(0L, remainingNanos), TimeUnit.NANOSECONDS);
                if (sender == null) throw unavailable(record, "JOURNAL_BUSY");
                try {
                    sender.send(record);
                } finally {
                    normal.add(sender);
                }
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw unavailable(record, "JOURNAL_INTERRUPTED");
        } catch (RejectedExecutionException full) {
            throw unavailable(record, "JOURNAL_BUSY");
        } catch (JMSException | ExecutionException | TimeoutException | RuntimeException failure) {
            throw unavailable(record, "JOURNAL_UNKNOWN");
        }
        if (System.nanoTime() - start >= remainingNanos) throw unavailable(record, "JOURNAL_LATE");
    }

    private IOException unavailable(JournalRecord record, String code) {
        readiness.block("JOURNAL_WRITE", "거래 기록 저장 상태를 확인하세요.");
        // 같은 저널로 오류를 다시 전송하지 않는다. 순번을 남겨 보류·미적재 대조에 사용한다.
        LOG.error("{} node={} boot={} seq={} tx={}", code, record.nodeId(), record.bootId(),
                record.sequence(), record.receipt().txId());
        return new IOException(code);
    }

    /** 접수한 거절 기록을 먼저 마감한 뒤 연결과 모든 세션을 회수한다. */
    @Override
    public void close() throws JMSException {
        rejections.shutdown();
        try {
            if (!rejections.awaitTermination(10, TimeUnit.SECONDS)) LOG.error("거절 기록 종료 시 미확인 작업이 남았습니다.");
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } finally {
            connection.close();
        }
    }
}
