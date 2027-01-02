package io.utililabs.jag.transaction;

import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeReadiness;
import io.utililabs.jag.transaction.journal.ArtemisJournal;
import io.utililabs.jag.transaction.journal.JournalHealth;
import io.utililabs.jag.transaction.journal.JournalStore;
import io.utililabs.jag.transaction.journal.JournalLoader;
import io.utililabs.jag.transaction.journal.JournalRecovery;
import org.apache.activemq.artemis.core.server.embedded.EmbeddedActiveMQ;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.core.env.Environment;
import jakarta.jms.ConnectionFactory;
import jakarta.jms.JMSException;
import io.utililabs.jag.transaction.journal.JournalServerConfig;
import org.springframework.boot.artemis.autoconfigure.ArtemisAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 업무 역할을 확인한 후에만 Boot 내장 Artemis와 거래 기록 통로를 조립한다. */
@Configuration(proxyBeanMethods = false)
@Import(ArtemisAutoConfiguration.class)
public class TransactionModuleConfiguration {
    @Bean
    ArtemisJournal artemisJournal(ConnectionFactory factory, NodeReadiness readiness) throws JMSException {
        return new ArtemisJournal(factory, readiness);
    }

    @Bean
    JournalStore journalStore(NamedParameterJdbcTemplate db, TransactionTemplate transaction, Environment environment) {
        return new JournalStore(db, transaction, environment.getProperty("jag.stats.enabled", Boolean.class, true));
    }

    @Bean
    JournalRecovery journalRecovery(EmbeddedActiveMQ broker, LocalNode node, NodeReadiness readiness,
                                    NamedParameterJdbcTemplate db, TransactionTemplate template) {
        return new JournalRecovery(broker, node, readiness, db, template);
    }

    @Bean
    JournalLoader journalLoader(ConnectionFactory factory, JournalStore store, JournalRecovery recovery,
                                ArtemisJournal journal) {
        // 송신기가 공통 ConnectionFactory의 로컬 연결·내구 정책을 먼저 고정한다.
        return new JournalLoader(factory, store, recovery);
    }

    @Bean
    JournalHealth journalHealth(NodeSettings node, NodeReadiness readiness) {
        return new JournalHealth(node, readiness);
    }

    @Bean
    DispatchLedger journalDispatchLedger(LocalNode node, ArtemisJournal journal, JournalHealth health) {
        return new JournalDispatchLedger(node, journal, health);
    }

    @Bean
    JournalServerConfig journalServerConfig(NodeSettings node) {
        return new JournalServerConfig(node);
    }
}
