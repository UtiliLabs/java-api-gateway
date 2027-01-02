package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.admin.FirstAdministrator;
import java.sql.SQLException;
import java.util.Objects;
import java.util.UUID;
import javax.sql.DataSource;
import org.postgresql.ds.PGSimpleDataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 최종 통합 시험의 전용 PostgreSQL 17에만 접속한다. 기동 도구가 지정한 루프백 포트로만 연결하고
 * 매번 새 스키마와 실행 역할을 만든다. 제품 테이블은 실제 설치 명령과 같은 Flyway가 만든다.
 */
public final class PostgresInstallation implements AutoCloseable {
    private final String suffix = UUID.randomUUID().toString().replace("-", "");
    private final String schema = "it_" + suffix;
    private final String role = "run_" + suffix;
    private final @NonNull PGSimpleDataSource source = new PGSimpleDataSource();
    private final JdbcClient admin;
    private final SchemaInstallation installation;
    private final TransactionTemplate transaction;
    private boolean schemaCreated;
    private boolean roleCreated;

    /** 전용 DB와 기동 도구가 준비되지 않으면 통합 시험은 실패한다. 다른 DB로 대체하지 않는다. */
    public PostgresInstallation() {
        source.setServerNames(new String[]{"127.0.0.1"});
        source.setPortNumbers(new int[]{Integer.parseInt(Objects.requireNonNull(System.getenv("JAG_IT_PG_PORT"),
                "최종 통합 시험 전용 PostgreSQL 17의 포트가 필요합니다."))});
        source.setDatabaseName("jag_integration");
        source.setUser("jag_integration");
        source.setPassword(Objects.requireNonNull(System.getenv("JAG_IT_PG_PASSWORD")));
        source.setConnectTimeout(5);
        source.setSocketTimeout(30);
        source.setCurrentSchema(schema);
        admin = JdbcClient.create(source);
        transaction = new TransactionTemplate(new JdbcTransactionManager(source));
        transaction.setTimeout(30);
        if (!admin.sql("SELECT current_database() = 'jag_integration' AND current_user = 'jag_integration' "
                + "AND current_setting('server_version_num')::integer / 10000 = 17")
                .query(Boolean.class).single()) {
            throw new IllegalStateException("통합 시험 전용 DB만 사용할 수 있습니다.");
        }
        try {
            // 식별자는 이 객체가 만든 소문자·숫자·밑줄뿐이다. 환경 입력을 SQL에 합치지 않는다.
            admin.sql("CREATE ROLE " + role + " NOLOGIN").update();
            roleCreated = true;
            admin.sql("CREATE SCHEMA " + schema).update();
            schemaCreated = true;
            admin.sql("GRANT USAGE ON SCHEMA " + schema + " TO " + role).update();
            installation = new SchemaInstallation(source, schema, DeploymentEnvironment.TEST, role);
        } catch (RuntimeException failed) {
            close();
            throw failed;
        }
    }

    /** 중단 후 재개 시나리오에서 실제 migration을 지정 버전까지만 적용한다. */
    void migrateThrough(String target) {
        org.flywaydb.core.Flyway.configure().dataSource(source).schemas(schema).defaultSchema(schema)
                .createSchemas(false).cleanDisabled(true).locations("classpath:db/migration")
                .encoding(java.nio.charset.StandardCharsets.UTF_8)
                .placeholders(java.util.Map.of("jagEnvironment", "TEST", "jagRuntimeRole", role))
                .target(target).load().migrate();
    }

    /** 동일 스키마를 잘못 지정한 설치 환경으로 판정한다. */
    SchemaInstallation installer(DeploymentEnvironment environment) {
        return new SchemaInstallation(source, schema, environment, role);
    }

    /** 설치·중단 후 재개·재실행을 같은 구현으로 수행한다. */
    public SchemaInstallation.State install(boolean optional, boolean handover, Runnable alongside) throws SQLException {
        var first = new FirstAdministrator(source);
        return installation.install(() -> first.create(DeploymentEnvironment.TEST, optional, handover, alongside));
    }

    /** 설치 계정과 같은 연결에서 DB 복구와 세션 폐기를 한 트랜잭션으로 실행한다. */
    public @NonNull DataSource installationSource() {
        return source;
    }

    /** 설치 상태를 읽는다. */
    public SchemaInstallation installer() {
        return installation;
    }

    /** 시험용 초기 자료를 만들고 확인할 때만 쓰는 소유자 연결이다. */
    public JdbcClient owner() {
        return admin;
    }

    /** 제품과 같은 연결로 등록·재기동 트랜잭션을 분리한다. */
    public TransactionTemplate transactions() {
        return transaction;
    }

    /** 설치 소유자 권한으로 제품 코드를 시험하지 않도록 현재 트랜잭션 안에서 실행 역할로 바꾼다. */
    public void runtime(java.util.function.Consumer<JdbcClient> work) {
        transaction.executeWithoutResult(_ -> {
            admin.sql("SET LOCAL ROLE " + role).update();
            work.accept(admin);
        });
    }

    /** 이번 객체가 만든 스키마와 역할만 정리한다. */
    @Override
    public void close() {
        if (schemaCreated) {
            admin.sql("DROP SCHEMA " + schema + " CASCADE").update();
            schemaCreated = false;
        }
        if (roleCreated) {
            admin.sql("DROP ROLE " + role).update();
            roleCreated = false;
        }
    }
}
