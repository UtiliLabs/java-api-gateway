package io.utililabs.jag.transaction;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import java.util.Set;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 복구와 대조를 끝낸 담당자가 지정한 순번만 유실로 기록한다. 거래 상태나 통계는 추정하지 않는다. */
public final class JournalGapConfirmation {
    private final JdbcClient db;
    private final TransactionTemplate transaction;

    /** 설치 도구에서 실행 역할 연결로만 구성한다. */
    public JournalGapConfirmation(@NonNull DataSource source) {
        db = JdbcClient.create(source);
        transaction = new TransactionTemplate(new JdbcTransactionManager(source));
        transaction.setTimeout(10);
    }

    /** 양 끝을 포함하는 단일 기동의 연속 구간이다. */
    public record Range(UUID boot, long first, long last, String loss) {
        /** 정책으로 기록하지 않은 값은 저장소 유실로 분류하지 않는다. */
        public Range {
            if (boot == null || first < 1 || first > last || !Set.of("CORRUPTED", "STORAGE_LOST").contains(loss)) {
                throw new IllegalArgumentException("회수 불가 구간을 확인하십시오.");
            }
        }

        /** 확인 대상에 원인도 포함하여 다른 구간의 무인 승인을 재사용하지 않는다. */
        public String scope() {
            return boot + "/" + first + "-" + last + "/" + loss;
        }
    }

    /** 중지된 인스턴스 한 대의 확정을 직렬화하고 증거와 감사 중 하나라도 실패하면 함께 취소한다. */
    public void confirm(String environment, String instance, Range gap, String operator, String reason) {
        if (operator.isBlank() || reason.isBlank()) throw new IllegalArgumentException("담당자와 대조 근거가 필요합니다.");
        transaction.executeWithoutResult(_ -> {
            var node = db.sql("""
                    SELECT node_id FROM node_instance WHERE node_name=:name AND environment=:env
                     AND (lease_until IS NULL OR lease_until<=clock_timestamp())
                     AND (heartbeat_at IS NULL OR heartbeat_at<clock_timestamp()-interval '20 seconds')
                     FOR UPDATE
                    """).param("name", instance).param("env", environment).query(UUID.class).single();
            int inserted = db.sql("""
                    INSERT INTO journal_gap(node_id,boot_id,from_seq,to_seq,reason)
                    SELECT :node,:boot,:first,:last,:loss
                     WHERE (EXISTS (SELECT 1 FROM node_instance WHERE node_id=:node AND boot_id=:boot)
                        OR EXISTS (SELECT 1 FROM transaction_trace WHERE node_id=:node AND boot_id=:boot))
                       AND NOT EXISTS (SELECT 1 FROM journal_gap WHERE node_id=:node AND boot_id=:boot
                                        AND from_seq<=:last AND to_seq>=:first)
                       AND NOT EXISTS (SELECT 1 FROM transaction_trace WHERE node_id=:node AND boot_id=:boot
                                        AND (result_record_seq BETWEEN :first AND :last
                                          OR response_record_seq BETWEEN :first AND :last))
                       AND NOT EXISTS (SELECT 1 FROM transaction_attempt WHERE node_id=:node AND boot_id=:boot
                                        AND record_seq BETWEEN :first AND :last)
                    """).param("node", node).param("boot", gap.boot()).param("first", gap.first())
                    .param("last", gap.last()).param("loss", gap.loss()).update();
            if (inserted != 1) throw new IllegalStateException("기존 기록과 회수 불가 구간을 대조하십시오.");
            new AdministrationAudit(db).record(environment, null, UUID.randomUUID().toString(),
                    AuditEntry.of(AuditAction.SETUP, "instances", node, instance)
                            .summary("저널 회수 불가 " + gap.scope() + " · 확인자 " + operator).reason(reason));
        });
    }
}
