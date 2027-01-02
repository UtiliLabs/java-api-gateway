package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.JdbcRows;
import org.jspecify.annotations.NonNull;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 설치 명령에서만 쓰는 인스턴스 등록 복구다. 서버를 폐기했거나 DB를 과거 시점으로 복원했을 때, 이미 쓴 거래 ID와 이전
 * 기동의 상태가 되살아나지 않게 한다. 실행 중인 인스턴스가 있으면 바꾸지 않는다. 모든 변경은 감사와 함께 확정한다.
 */
public final class InstanceRecovery {
    /** 기동 이력을 지우고 지금까지의 시각을 모두 쓴 것으로 기록한다. 이후 번호는 이전 번호보다 항상 뒤에 온다. */
    private static final String RELEASE = """
            UPDATE node_instance
               SET boot_id = NULL, state = CASE WHEN state='EXCLUDED' THEN state ELSE 'OFFLINE' END, ready = false, boot_generation = (boot_generation + :step) % 30000,
                   txid_hwm = (SELECT array_agg(GREATEST(used, CAST(extract(epoch FROM clock_timestamp()) * 1000 AS bigint))
                                                ORDER BY slot)
                                 FROM unnest(txid_hwm) WITH ORDINALITY AS reserved(used, slot))
            """;
    private final JdbcClient db;
    private final AdministrationAudit audit;
    private final TransactionTemplate transaction;
    private final String environment;

    /** 설치 계정의 연결을 받는다. 연결 원천은 호출자가 소유한다. */
    public InstanceRecovery(@NonNull DataSource installation, DeploymentEnvironment environment) {
        this.db = JdbcClient.create(installation);
        this.audit = new AdministrationAudit(db);
        this.transaction = new TransactionTemplate(new JdbcTransactionManager(installation));
        this.transaction.setTimeout(15);
        this.environment = environment.name();
    }

    /** 등록된 인스턴스를 이름 순으로 읽는다. */
    public List<Instance> instances() {
        return db.sql("""
                SELECT n.node_name, n.software_version, n.state, n.ready, n.context_path, n.applied_generation,
                       n.applied_snapshot_id = a.snapshot_id AS same_release,
                       COALESCE(n.lease_until > clock_timestamp(), false) AS alive, n.drain_state, a.generation
                  FROM node_instance n LEFT JOIN active_release a ON a.environment = n.environment
                 WHERE n.environment = :env ORDER BY n.node_name
                """).param("env", environment).query((row, _) -> new Instance(row.getString("node_name"),
                row.getString("software_version"), row.getString("state"), row.getBoolean("alive"), row.getBoolean("ready"),
                row.getString("drain_state"), row.getString("context_path"),
                row.getBoolean("same_release") && row.getObject("applied_generation", Long.class) != null
                        && row.getLong("applied_generation") == row.getLong("generation"))).list();
    }

    /**
     * 폐기한 서버의 인스턴스 ID를 새 서버가 이어 쓰게 한다. 이전 서버의 중지는 운영자가 확인한 뒤에 부른다.
     *
     * @throws IllegalStateException 등록되지 않았거나 아직 실행 중이다
     */
    public void takeover(String name, String reason, String operator) {
        transaction.executeWithoutResult(_ -> {
            var row = JdbcRows.required(db.sql("""
                    SELECT node_id, COALESCE(lease_until > clock_timestamp(), false) AS alive FROM node_instance
                     WHERE environment = :env AND lower(node_name COLLATE "C") = lower(CAST(:name AS varchar) COLLATE "C")
                       FOR UPDATE
                    """).param("env", environment).param("name", name)
                    .query((found, _) -> new Registered(found.getObject("node_id", UUID.class), found.getBoolean("alive")))
                    .optional(), () -> new IllegalStateException("등록된 인스턴스가 아닙니다."));
            if (row.alive()) {
                throw new IllegalStateException("아직 실행 중인 인스턴스입니다. 이전 서버를 중지하고 20초 뒤에 다시 실행하십시오.");
            }
            db.sql(RELEASE + " WHERE node_id = :node").param("step", 0).param("node", row.node()).update();
            record(row.node(), name, "인스턴스 ID 인수 · 확인자 " + operator, reason);
        });
    }

    /**
     * 백업에서 복원한 DB를 다시 쓸 수 있게 한다. 모든 인스턴스의 기동 이력을 비우고 복구 세대를 올려, 복원 전에 진행하던
     * 적용 결과가 새 기록으로 받아들여지지 않게 한다.
     *
     * @param alongside 같은 트랜잭션에서 함께 되돌릴 다른 모듈의 상태. 로그인 세션처럼 과거 값이 되살아나면 안 되는 것이다
     * @return 새 복구 세대
     * @throws IllegalStateException 실행 중인 인스턴스가 있다
     */
    public long restored(String backup, String reason, String operator, Runnable alongside) {
        return java.util.Objects.requireNonNull(transaction.execute(_ -> {
            db.sql("LOCK TABLE node_instance IN SHARE ROW EXCLUSIVE MODE").update();
            if (db.sql("SELECT EXISTS (SELECT 1 FROM node_instance WHERE lease_until > clock_timestamp())")
                    .query(Boolean.class).single()) {
                throw new IllegalStateException("실행 중인 인스턴스가 있습니다. 모두 중지하고 20초 뒤에 다시 실행하십시오.");
            }
            db.sql(RELEASE).param("step", 1).update();
            long epoch = db.sql("""
                    INSERT INTO system_setting (setting_key, value_type, safe_value, version) VALUES ('recovery.epoch', 'NUMBER', '1', 1)
                    ON CONFLICT (setting_key) DO UPDATE
                       SET safe_value = to_jsonb(CAST(CAST(system_setting.safe_value AS text) AS bigint) + 1),
                           version = system_setting.version + 1, updated_at = clock_timestamp()
                    RETURNING CAST(CAST(safe_value AS text) AS bigint)
                    """).query(Long.class).single();
            alongside.run();
            record(null, "DATABASE", "DB 복원 뒤 재개 · 백업 " + backup + " · 확인자 " + operator, reason);
            return epoch;
        }));
    }

    private void record(UUID node, String target, String summary, String reason) {
        audit.record(environment, null, UUID.randomUUID().toString(),
                AuditEntry.of(AuditAction.SETUP, "instances", node, target).summary(summary).reason(reason));
    }

    private record Registered(UUID node, boolean alive) {}

    /**
     * 등록된 인스턴스의 현재 상태다.
     *
     * @param alive 최근 20초 안에 살아 있음을 알렸다
     * @param current 지금 운영 중인 설정을 쓰고 있다
     */
    public record Instance(String name, String version, String state, boolean alive, boolean ready, String drain,
                           String contextPath, boolean current) {}
}
