package io.utililabs.jag.transaction.journal;

import jakarta.jms.Connection;
import jakarta.jms.DeliveryMode;
import jakarta.jms.JMSException;
import jakarta.jms.MessageProducer;
import jakarta.jms.Session;
import tools.jackson.databind.json.JsonMapper;

/** 한 번에 요청 하나만 쓰는 비트랜잭션 JMS 세션과 영속 송신기다. 세션은 소유 연결과 함께 종료한다. */
final class JournalSender {
    private final Session session;
    private final MessageProducer producer;

    JournalSender(Connection connection) throws JMSException {
        session = connection.createSession(false, Session.AUTO_ACKNOWLEDGE);
        producer = session.createProducer(session.createQueue(JournalServerConfig.MAIN));
        producer.setDeliveryMode(DeliveryMode.PERSISTENT);
        producer.setTimeToLive(0);
    }

    /** 메시지 식별 값은 재전달·보류 대조용이다. 본문은 버전이 있는 UTF-8 JSON만 허용한다. */
    void send(JournalRecord record) throws JMSException {
        var message = session.createBytesMessage();
        message.setStringProperty("node_id", record.nodeId().toString());
        message.setStringProperty("boot_id", record.bootId().toString());
        message.setLongProperty("record_seq", record.sequence());
        message.setStringProperty("record_type", record.kind().name());
        message.setStringProperty("tx_id", record.receipt().txId().toString());
        message.setLongProperty("received_at", record.receipt().receivedAt().toEpochMilli());
        var bytes = JsonMapper.shared().writeValueAsBytes(record);
        if (bytes.length > JournalRecord.MAX_BYTES) throw new JMSException("저널 메시지 크기 초과");
        message.writeBytes(bytes);
        producer.send(message);
    }
}
