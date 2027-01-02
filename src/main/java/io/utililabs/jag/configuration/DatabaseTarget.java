package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import static java.util.Objects.requireNonNull;
import static io.utililabs.jag.configuration.InstallationFinding.failed;
import static io.utililabs.jag.configuration.InstallationFinding.of;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Properties;
import java.util.regex.Pattern;
import javax.sql.DataSource;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * 설치 시 두 계정으로 같은 PostgreSQL의 전용 스키마·쓰기 주체·TLS 경계를 대조한다.
 * JDBC URL과 접속 비밀을 진단 결과로 내보내지 않는다. 확인 중 DDL이나 데이터 변경은 수행하지 않는다.
 */
public final class DatabaseTarget {
    private static final Pattern URL = Pattern.compile("jdbc:postgresql://[A-Za-z0-9.,:_\\[\\]\\-]+/[A-Za-z0-9_\\-]+");
    private static final Pattern NAME = Pattern.compile("[a-z_][a-z0-9_]{0,62}");
    private final @NonNull DataSource migration;
    private final @NonNull DataSource runtime;
    private final String schema;
    private final String ownerRole;
    private final String runtimeRole;
    private final DeploymentEnvironment environment;

    /** 동일한 접속 주소에 서로 다른 계정을 연결한다. 보호 설정 누락과 임의 JDBC 옵션은 거절한다. */
    public DatabaseTarget(String url, String schema, DeploymentEnvironment environment, String rootCertificate,
                          String owner, String ownerPassword, String user, String userPassword) {
        if (url == null || !URL.matcher(url).matches() || rootCertificate == null || rootCertificate.isBlank()) {
            throw new IllegalArgumentException("DB 주소와 CA 인증서 경로를 확인하십시오.");
        }
        this.schema = name(schema, "스키마");
        if (schema.equals("public") || schema.equals("information_schema")) {
            throw new IllegalArgumentException("공용 스키마 대신 JAG 전용 스키마를 지정하십시오.");
        }
        this.ownerRole = name(owner, "설치 계정");
        this.runtimeRole = name(user, "실행 계정");
        if (ownerRole.equals(runtimeRole) || runtimeRole.equals("public")) {
            throw new IllegalArgumentException("설치 계정과 실행 계정을 나누십시오.");
        }
        this.environment = Objects.requireNonNull(environment);
        migration = source(url, rootCertificate, owner, ownerPassword);
        runtime = source(url, rootCertificate, user, userPassword);
    }

    private static String name(String value, String label) {
        if (value == null || !NAME.matcher(value).matches() || value.startsWith("pg_")) {
            throw new IllegalArgumentException(label + " 이름은 영문 소문자·숫자·_만 쓸 수 있습니다.");
        }
        return value;
    }

    private @NonNull DataSource source(String url, String root, String user, String password) {
        if (password == null || password.isEmpty()) {
            throw new IllegalArgumentException("보호된 DB 계정 설정이 필요합니다.");
        }
        Properties options = new Properties();
        options.setProperty("sslmode", "verify-full");
        options.setProperty("sslrootcert", root);
        options.setProperty("currentSchema", schema);
        options.setProperty("targetServerType", "primary");
        options.setProperty("connectTimeout", "5");
        options.setProperty("socketTimeout", "30");
        var source = new DriverManagerDataSource(requireNonNull(url), requireNonNull(user), password);
        source.setConnectionProperties(options);
        return source;
    }

    /** 모든 설치 변경에 앞서 동일한 쓰기 DB와 계정 분리를 항목별로 확인한다. 연결하지 못하면 대상은 null이다. */
    public Examination examine() {
        var findings = new ArrayList<InstallationFinding>();
        Session owner = open(migration, "설치 계정", findings);
        Session user = open(runtime, "실행 계정", findings);
        if (owner == null || user == null) {
            return new Examination(null, findings);
        }
        findings.add(of("DATABASE_VERSION", owner.version() / 10_000 == 17, "PostgreSQL 17." + owner.version() % 10_000,
                "PostgreSQL 17이 필요합니다. 지금은 " + owner.version() / 10_000 + "입니다."));
        findings.add(of("DATABASE_ENCODING", owner.encoding().equals("UTF8"), "문자셋 UTF-8",
                "문자셋이 UTF-8이 아닙니다. UTF-8로 DB를 새로 만드십시오."));
        findings.add(of("DATABASE_TLS", owner.tls() && user.tls(), "TLS 연결과 서버 인증서 확인", "암호화되지 않은 연결입니다."));
        findings.add(of("DATABASE_PRIMARY", owner.writable() && user.writable() && owner.database().equals(user.database())
                && owner.server().equals(user.server()), "쓸 수 있는 주 서버",
                "두 계정이 같은 주 서버에 연결되지 않았습니다. 복제본 주소가 아닌지 확인하십시오."));
        findings.add(of("DATABASE_SCHEMA", owner.present() && owner.owns() && owner.creates() && user.present(),
                "전용 스키마 " + schema, "설치 계정이 소유한 스키마가 필요합니다. DB 관리자에게 요청하십시오: CREATE SCHEMA " + schema
                        + " AUTHORIZATION " + ownerRole + "; GRANT USAGE ON SCHEMA " + schema + " TO " + runtimeRole + ";"));
        boolean separated = !owner.elevated() && !user.elevated() && !user.creates() && !user.owns() && !user.databaseCreate();
        findings.add(of("DATABASE_ACCOUNTS", separated, "설치 계정과 실행 계정의 권한 분리",
                "슈퍼유저·역할 생성 권한이 있거나, 실행 계정에 테이블을 만드는 권한이 있습니다."));
        return new Examination(environment.name() + "/" + owner.database() + "/" + schema, findings);
    }

    private Session open(DataSource source, String account, List<InstallationFinding> findings) {
        try {
            return JdbcClient.create(requireNonNull(source)).sql("""
                    SELECT current_database() AS database_name,
                           concat_ws('|', inet_server_addr(), inet_server_port(), extract(epoch FROM pg_postmaster_start_time())) AS server,
                           current_setting('server_version_num')::int AS version,
                           current_setting('server_encoding') AS encoding,
                           current_setting('transaction_read_only') = 'off' AND NOT pg_is_in_recovery() AS writable,
                           EXISTS (SELECT 1 FROM pg_catalog.pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl) AS tls,
                           EXISTS (SELECT 1 FROM pg_catalog.pg_roles privileged
                                    WHERE pg_has_role(privileged.oid, 'MEMBER') AND (privileged.rolsuper
                                       OR privileged.rolcreatedb OR privileged.rolcreaterole
                                       OR privileged.rolreplication OR privileged.rolbypassrls)) AS elevated,
                           COALESCE(current_schema() = :schema, false) AS present,
                           COALESCE(has_schema_privilege(ns.oid, 'CREATE'), false) AS creates,
                           COALESCE(pg_has_role(ns.nspowner, 'MEMBER'), false) AS owns,
                           has_database_privilege(current_database(), 'CREATE') AS database_create
                      FROM pg_catalog.pg_roles r LEFT JOIN pg_catalog.pg_namespace ns ON ns.nspname = :schema
                     WHERE r.rolname = current_user
                    """).param("schema", schema).query((row, _) -> new Session(row.getString("database_name"),
                    row.getString("server"), row.getInt("version"), row.getString("encoding"), row.getBoolean("writable"),
                    row.getBoolean("tls"), row.getBoolean("elevated"), row.getBoolean("present"), row.getBoolean("creates"),
                    row.getBoolean("owns"), row.getBoolean("database_create"))).single();
        } catch (DataAccessException failure) {
            findings.add(failed("DATABASE_CONNECTION", account + ": " + cause(failure)));
            return null;
        }
    }

    /** 원래 메시지에는 주소와 계정이 들어갈 수 있어 SQLSTATE 계열로만 구분한다. */
    private static String cause(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && sql.getSQLState() != null) {
                return switch (sql.getSQLState().substring(0, 2)) {
                    case "28" -> "계정 또는 비밀번호가 맞지 않습니다.";
                    case "3D" -> "DB가 없습니다. DB 이름을 확인하십시오.";
                    case "53" -> "DB 연결 수가 가득 찼습니다.";
                    default -> "연결하지 못했습니다. 주소·방화벽·서버 인증서와 CA 파일을 확인하십시오.";
                };
            }
        }
        return "연결하지 못했습니다. 주소·방화벽·서버 인증서와 CA 파일을 확인하십시오.";
    }

    /** 현재 DB 설치 이력 원천을 돌려준다. DDL은 설치 명령에서만 실행한다. */
    public SchemaInstallation installation() {
        return new SchemaInstallation(migration, schema, environment, runtimeRole);
    }

    /** 최초 권한과 감사를 만드는 설치 전용 원천이다. 웹 애플리케이션에 노출하지 않는다. */
    public @NonNull DataSource installationDataSource() {
        return migration;
    }

    /** 복구 적재는 설치 소유자 권한을 사용하지 않고 검증한 실행 역할로만 수행한다. */
    public @NonNull DataSource runtimeDataSource() {
        return runtime;
    }

    /** 배포 전 런타임 계정의 실제 접근 권한을 읽기 전용 SQL로 판정한다. */
    public InstallationFinding privileges() {
        return privileges(JdbcClient.create(runtime));
    }

    /** 설치와 기동에서 같은 실행 권한을 읽기 전용으로 점검한다. */
    static InstallationFinding privileges(JdbcClient db) {
        int unsafe = db.sql("""
                SELECT count(*) FROM pg_catalog.pg_class c
                 WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind IN ('r', 'p')
                   AND (pg_has_role(c.relowner, 'MEMBER') OR has_table_privilege(c.oid, 'TRUNCATE')
                        OR (c.relname IN ('flyway_schema_history', 'admin_menu_action')
                            AND has_table_privilege(c.oid, 'INSERT,UPDATE,DELETE'))
                        OR (c.relname IN ('audit_event', 'config_reference', 'config_change')
                            AND (has_any_column_privilege(c.oid, 'UPDATE') OR has_table_privilege(c.oid, 'DELETE')))
                        OR (c.relname IN ('config_version', 'release_snapshot')
                            AND (has_table_privilege(c.oid, 'DELETE') OR EXISTS (
                                SELECT 1 FROM pg_catalog.pg_attribute a
                                 WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
                                   AND a.attname <> 'state'
                                   AND NOT (c.relname = 'config_version' AND a.attname IN ('updated_at', 'updated_by'))
                                   AND has_column_privilege(c.oid, a.attnum, 'UPDATE')))))
                """).query(Integer.class).single();
        Boolean access = db.sql("""
                SELECT NOT has_schema_privilege(current_schema(), 'CREATE')
                   AND NOT has_database_privilege(current_database(), 'CREATE')
                   AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles r
                                    WHERE pg_has_role(r.oid, 'MEMBER') AND (r.rolsuper OR r.rolbypassrls
                                        OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication))
                   AND has_table_privilege('admin_user', 'SELECT')
                   AND has_table_privilege('admin_session', 'INSERT')
                   AND has_table_privilege('admin_session', 'UPDATE')
                   AND has_table_privilege('admin_menu_action', 'SELECT')
                   AND has_table_privilege('audit_event', 'INSERT')
                   AND has_table_privilege('node_instance', 'INSERT')
                   AND has_table_privilege('node_instance', 'UPDATE')
                   AND has_table_privilege('node_cache_state', 'INSERT')
                   AND has_table_privilege('node_cache_state', 'UPDATE')
                   AND has_table_privilege('node_deployment_status', 'UPDATE')
                   AND has_table_privilege('active_release', 'SELECT')
                   AND has_table_privilege('release_snapshot', 'SELECT')
                   AND has_column_privilege('release_snapshot', 'state', 'UPDATE')
                   AND has_column_privilege('config_version', 'state', 'UPDATE')
                   AND has_column_privilege('config_version', 'updated_by', 'UPDATE')
                   AND has_column_privilege('config_version', 'updated_at', 'UPDATE')
                   AND has_table_privilege('config_version', 'INSERT')
                   AND has_table_privilege('config_reference', 'INSERT')
                   AND has_table_privilege('config_change', 'INSERT')
                """).query(Boolean.class).single();
        return of("DATABASE_PRIVILEGES", unsafe == 0 && access, "실행 계정의 테이블 권한",
                "실행 계정의 테이블 권한이 설치 때와 다릅니다. 권한을 직접 바꾼 적이 있는지 확인하십시오.");
    }

    /**
     * 한 번의 DB 점검 결과다.
     *
     * @param target 변경 전에 확인할 대상(환경/DB/스키마). 연결하지 못했으면 null이다
     */
    public record Examination(String target, List<InstallationFinding> findings) {
        /** 목록을 바꿀 수 없게 고정한다. */
        public Examination {
            findings = List.copyOf(findings);
        }

        /** 모든 항목이 통과했으면 참이다. */
        public boolean passed() {
            return target != null && findings.stream().noneMatch(finding -> finding.level() == InstallationFinding.Level.FAIL);
        }
    }

    private record Session(String database, String server, int version, String encoding, boolean writable, boolean tls,
                           boolean elevated, boolean present, boolean creates, boolean owns, boolean databaseCreate) {}
}
