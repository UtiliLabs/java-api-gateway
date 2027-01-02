package io.utililabs.jag.transaction.journal;

import static java.util.Objects.requireNonNull;
import jakarta.jms.BytesMessage;
import jakarta.jms.ConnectionFactory;
import jakarta.jms.JMSException;
import jakarta.jms.Session;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.apache.activemq.artemis.core.server.embedded.EmbeddedActiveMQ;
import org.springframework.boot.artemis.autoconfigure.ArtemisAutoConfiguration;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;

/** 중지된 인스턴스의 디스크를 독점해 기존 기록만 처리한다. 웹·업무 라우터·대상 송신기는 조립하지 않는다. */
public final class OfflineJournal {
    private OfflineJournal() {}

    /** 한 번에 읽은 원본의 처리 수와 남은 두 큐의 수다. 지연 재전달도 잔여 수에 포함한다. */
    public record Counts(long processed, long pending, long held) {}

    /** 원래 노드와 환경을 확인한 뒤 한 건씩 확정한다. 앞에서 처리한 건은 뒤의 실패로 취소되지 않는다. */
    public static Counts run(Path directory, UUID node, String environment, boolean replay, JournalStore store)
            throws JMSException {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("offlineJournal", requireNonNull(Map.of(
                    "spring.artemis.mode", "embedded", "spring.artemis.embedded.persistent", true,
                    "spring.jms.cache.enabled", false))));
            context.registerBean(JournalServerConfig.class, () -> new JournalServerConfig(directory));
            context.register(ArtemisAutoConfiguration.class);
            context.refresh();
            var broker = context.getBean(EmbeddedActiveMQ.class).getActiveMQServer();
            var factory = ArtemisJournal.localFactory(context.getBean(ConnectionFactory.class));
            var main = broker.locateQueue(JournalServerConfig.MAIN);
            var hold = broker.locateQueue(JournalServerConfig.HOLD);
            long limit = (replay ? hold : main).getMessageCount();
            long count = 0;
            try (var connection = factory.createConnection();
                 var session = connection.createSession(Session.SESSION_TRANSACTED);
                 var consumer = session.createConsumer(session.createQueue(replay ? JournalServerConfig.HOLD : JournalServerConfig.MAIN));
                 var producer = replay ? session.createProducer(session.createQueue(JournalServerConfig.MAIN)) : null) {
                connection.start();
                while (count < limit) {
                    var message = consumer.receive(500);
                    if (message == null) break;
                    if (!node.toString().equals(message.getObjectProperty("node_id"))) {
                        throw new IllegalArgumentException("저널 소유 인스턴스가 다릅니다.");
                    }
                    if (!JournalRecovery.isMarker(message)) {
                        var record = JournalLoader.decode(message);
                        if (!environment.equals(record.receipt().environment())) {
                            throw new IllegalArgumentException("저널과 DB 환경이 다릅니다.");
                        }
                        if (replay) {
                            ((BytesMessage) message).reset();
                            if (producer == null) throw new IllegalStateException("저널 복구 송신기가 없습니다.");
                            producer.send(message);
                        } else {
                            try {
                                store.load(List.of(record));
                            } catch (JournalStore.MissingDispatch pending) {
                                // 지연된 선행 메시지를 먼저 꺼낼 수 있게 원래 큐에 보존한다.
                                session.rollback();
                                limit--;
                                continue;
                            }
                        }
                    }
                    session.commit();
                    count++;
                }
            }
            return new Counts(count, main.getMessageCount(), hold.getMessageCount());
        }
    }
}
