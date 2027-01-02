package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import static java.util.Objects.requireNonNull;
import java.util.List;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * WAR 기동 때 실행 계정으로 설치 결과를 확인한다. 설치 계정이나 자동 복구 경로를 제공하지 않는다.
 * DB 연결 실패는 노드 등록 수명주기가 처리하고 환경·권한·이력 불일치는 기동을 거절한다.
 */
public final class RuntimeInstallation {
    private final @NonNull DataSource source;
    private final List<InstallationCheck> checks;
    private final String schema;
    private final String user;
    private final DeploymentEnvironment environment;

    /** 실제 컨테이너 데이터 원천과 해당 설치에서 기대하는 역할·스키마를 받는다. */
    public RuntimeInstallation(DataSource source, String schema, String user, DeploymentEnvironment environment,
                               List<InstallationCheck> checks) {
        this.checks = List.copyOf(checks);
        this.source = requireNonNull(source);
        this.schema = schema;
        this.user = user;
        this.environment = environment;
    }

    /** 등록 트랜잭션에서 재대조할 설치 버전을 반환한다. 재접속으로 등록을 다시 시도하면 DB를 새로 확인한다. */
    public String requireInstalled() {
        var db = JdbcClient.create(source);
        boolean valid = db.sql("""
                SELECT current_user = :role AND current_schema() = :schema
                   AND current_setting('server_version_num')::int / 10000 = 17
                   AND current_setting('server_encoding') = 'UTF8'
                   AND current_setting('transaction_read_only') = 'off' AND NOT pg_is_in_recovery()
                   AND EXISTS (SELECT 1 FROM pg_catalog.pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl)
                """).param("role", user).param("schema", schema).query(Boolean.class).single();
        if (!valid) {
            throw new IllegalStateException("DB 서버·전용 스키마·실행 계정·TLS 설정을 확인하십시오.");
        }
        var installation = new SchemaInstallation(source, schema, environment, user);
        String version = installation.version();
        if (installation.inspect() != SchemaInstallation.State.INSTALLED) {
            throw new IllegalStateException("설치 이력·환경·관리자 상태가 맞지 않습니다. jag setup status로 확인하십시오.");
        }
        if (DatabaseTarget.privileges(db).level() != InstallationFinding.Level.PASS) {
            throw new IllegalStateException("실행 계정 권한이 설치 계약과 다릅니다. jag setup check로 확인하십시오.");
        }
        // 같은 설치 안에서만 기동할 수 있다. 환경 코드가 다른 운영 구성이나 불완전한 초기 자료는 사용하지 않는다.
        boolean complete = db.sql("""
                SELECT EXISTS (SELECT 1 FROM active_release a JOIN release_snapshot r ON r.snapshot_id = a.snapshot_id
                                WHERE a.environment = :env AND r.environment = :env AND a.generation > 0)
                   AND EXISTS (SELECT 1 FROM system_setting WHERE setting_key = 'admin.authentication'
                                AND safe_value->>'mfa' IN ('REQUIRED', 'OPTIONAL')
                                AND safe_value->>'setupLink' IN ('EMAIL', 'HANDOVER'))
                   AND (:env <> 'PROD' OR NOT EXISTS (SELECT 1 FROM system_setting
                           WHERE setting_key = 'installation.profile' AND safe_value = '"QUICKSTART"'::jsonb))
                """).param("env", environment.name()).query(Boolean.class).single();
        if (!complete) {
            throw new IllegalStateException("운영 구성 또는 인증 정책을 확인할 수 없습니다. 설치 상태를 확인하십시오.");
        }
        for (var check : checks) {
            var result = check.inspect();
            if (result.level() == InstallationFinding.Level.FAIL) throw new IllegalStateException(result.message());
        }
        return version;
    }
}
