package io.utililabs.jag.configuration;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;
import javax.sql.DataSource;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.installation.SchemaStateInspector;
import org.flywaydb.core.Flyway;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 설치·기동 검사용 Flyway 경계. 기동에서는 상태만 읽고 변경은 설치 명령에서만 수행한다.
 * 설치 전체의 잠금과 Flyway 자체 잠금을 함께 사용한다. DB 객체는 사전에 만든 전용 스키마에만 생성한다.
 */
public final class SchemaInstallation {
    /** 이전 버전 인스턴스가 실행 중이어도 적용할 수 있는 migration의 첫 부분에 적는 표시다. */
    static final String ROLLING = "-- jag:rolling";
    private static final String LOCATION = "db/migration";
    private final @NonNull DataSource migration;
    private final DeploymentEnvironment environment;
    private final String schema;
    private final Flyway flyway;

    /** null과 공용 스키마를 거절한다. 데이터 원천과 그 수명은 호출자가 소유한다. */
    SchemaInstallation(@NonNull DataSource migration, String schema, DeploymentEnvironment environment, String runtimeRole) {
        this.migration = Objects.requireNonNull(migration);
        this.environment = Objects.requireNonNull(environment);
        if (schema == null || !schema.matches("[a-z_][a-z0-9_]{0,62}") || schema.startsWith("pg_")
                || schema.equals("public") || schema.equals("information_schema")) {
            throw new IllegalArgumentException("JAG 전용 스키마가 필요합니다.");
        }
        this.schema = schema;
        this.flyway = Flyway.configure().dataSource(migration)
                .defaultSchema(schema).schemas(schema).createSchemas(false)
                .locations("classpath:" + LOCATION).encoding(StandardCharsets.UTF_8)
                .placeholders(Map.of("jagEnvironment", environment.name(), "jagRuntimeRole", runtimeRole))
                .cleanDisabled(true).baselineOnMigrate(false).outOfOrder(false)
                .validateOnMigrate(true).validateMigrationNaming(true).failOnMissingLocations(true)
                .ignoreMigrationPatterns("*:pending").lockRetryCount(3).load();
    }

    /** 설치 이력과 대상 스키마를 읽어 변경 없이 구분한다. 무결성이 불분명한 경우 변경할 수 없다. */
    public State inspect() {
        return SchemaStateInspector.inspect(migration, schema, environment, flyway);
    }

    /** 적용된 마지막 스키마 버전이다. 아직 설치하지 않았으면 빈 문자열이다. */
    public String version() {
        var current = flyway.info().current();
        return current == null ? "" : current.getVersion().getVersion();
    }

    /** 이 WAR가 아직 적용하지 않은 변경을 순서대로 돌려준다. */
    public List<Change> pending() {
        return Arrays.stream(flyway.info().pending())
                .<Change>map(info -> new Change(info.getVersion().getVersion(), info.getDescription(), rolling(info.getScript()))).toList();
    }

    private static boolean rolling(String script) {
        try {
            return new ClassPathResource(LOCATION + "/" + script).getContentAsString(requireNonNull(StandardCharsets.UTF_8))
                    .lines().limit(10).anyMatch(line -> line.strip().equals(ROLLING));
        } catch (IOException failure) {
            throw new UncheckedIOException("설치 파일을 읽을 수 없습니다.", failure);
        }
    }

    /** 시험용 Quick Start로 설치한 DB이면 참이다. 아직 설치하지 않은 DB에는 부르지 않는다. */
    public boolean trial() {
        return JdbcClient.create(migration).sql("""
                SELECT EXISTS (SELECT 1 FROM system_setting
                                WHERE setting_key = 'installation.profile' AND safe_value = '"QUICKSTART"')
                """).query(Boolean.class).single();
    }

    /** 최초 관리자를 만드는 트랜잭션 안에서만 부른다. 이미 쓰고 있는 DB를 나중에 시험용으로 바꾸지 않는다. */
    public void markTrial() {
        JdbcClient.create(migration).sql("""
                INSERT INTO system_setting (setting_key, value_type, safe_value, version)
                VALUES ('installation.profile', 'TEXT', '"QUICKSTART"', 1)
                """).update();
    }

    /**
     * 빈 스키마에 설치하거나 중단한 설치를 이어서 끝낸다. 최초 계정과 감사는 호출자의 트랜잭션이 함께 확정한다.
     * 중단 시 이미 적용한 migration을 되돌리지 않는다.
     */
    public State install(Runnable createFirstAdmin) throws SQLException {
        Objects.requireNonNull(createFirstAdmin);
        return exclusively(before -> before == State.EMPTY || before == State.NEEDS_MIGRATION || before == State.NEEDS_ADMIN, () -> {
            flyway.migrate();
            if (inspect() == State.NEEDS_ADMIN) {
                createFirstAdmin.run();
            }
        });
    }

    /** 이전 버전 DB를 이 WAR의 버전으로 올린다. 백업과 인스턴스 중지 근거를 감사에 남긴다. */
    public State upgrade(String backup, String drain) throws SQLException {
        return exclusively(before -> before == State.UPGRADE_REQUIRED, () -> {
            String from = version();
            // 확인 화면을 보고 있는 동안 기동한 서버도 배타 잠금을 잡은 뒤 다시 확인한다.
            if (pending().stream().anyMatch(change -> !change.rolling())
                    && new InstanceRecovery(migration, environment).instances().stream().anyMatch(value -> value.alive())) {
                throw new IllegalStateException("업그레이드 확인 후 실행 중인 인스턴스가 발견되었습니다. 중지 후 다시 실행하십시오.");
            }
            flyway.migrate();
            var transaction = new TransactionTemplate(new JdbcTransactionManager(migration));
            transaction.executeWithoutResult(_ -> new AdministrationAudit(JdbcClient.create(migration))
                    .record(environment.name(), null, UUID.randomUUID().toString(),
                            AuditEntry.of(AuditAction.SETUP, "installation", null, "DATABASE")
                                    .summary("DB 업그레이드 · 백업 " + backup + " · 인스턴스 " + drain)
                                    .change("version", from, version())));
        });
    }

    private State exclusively(Predicate<State> accepted, Runnable change) throws SQLException {
        try (Connection connection = migration.getConnection()) {
            if (!lock(connection, true)) {
                throw new IllegalStateException("다른 설치 작업이 진행 중입니다.");
            }
            try {
                State before = inspect();
                if (before == State.INSTALLED) {
                    return before;
                }
                if (!accepted.test(before)) {
                    throw new IllegalStateException("현재 스키마 상태에 적용할 수 없는 명령입니다.");
                }
                change.run();
                State after = inspect();
                if (after != State.INSTALLED) {
                    throw new IllegalStateException("설치 상태를 확인하십시오.");
                }
                return after;
            } finally {
                // 풀에 반납한 세션에 잠금이 남지 않게 해제한다.
                if (!lock(connection, false)) {
                    throw new IllegalStateException("설치 잠금 소유권을 확인하십시오.");
                }
            }
        }
    }

    private boolean lock(Connection connection, boolean acquire) throws SQLException {
        String sql = acquire
                ? "SELECT pg_try_advisory_lock(hashtext(current_database()), hashtext(?))"
                : "SELECT pg_advisory_unlock(hashtext(current_database()), hashtext(?))";
        try (var statement = connection.prepareStatement(sql)) {
            statement.setString(1, schema);
            statement.setQueryTimeout(5);
            try (var rows = statement.executeQuery()) {
                return rows.next() && rows.getBoolean(1);
            }
        }
    }

    /**
     * 아직 적용하지 않은 스키마 변경 하나다.
     *
     * @param rolling 이전 버전 인스턴스를 켜 둔 채 적용할 수 있다
     */
    public record Change(String version, String description, boolean rolling) {}

    /** 이력 오류와 관리자가 아직 없는 최초 설치를 구별한다. */
    public enum State {
        EMPTY, NEEDS_MIGRATION, NEEDS_ADMIN, INSTALLED, UPGRADE_REQUIRED, CONFLICT
    }
}
