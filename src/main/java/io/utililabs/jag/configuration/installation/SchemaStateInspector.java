package io.utililabs.jag.configuration.installation;

import static java.util.Objects.requireNonNull;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.SchemaInstallation.State;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 변경 없이 대상과 Flyway 이력·초기 계정 상태를 대조한다. 설치 잠금 획득 후에도 다시 호출한다. */
public final class SchemaStateInspector {
    private SchemaStateInspector() {}

    /** 설치 이력과 대상 스키마를 읽어 변경 없이 구분한다. 무결성이 불분명한 경우 변경할 수 없다. */
    public static State inspect(DataSource migration, String schema, DeploymentEnvironment environment, Flyway flyway) {
        JdbcClient db = JdbcClient.create(requireNonNull(migration));
        String current = db.sql("SELECT current_schema()").query(String.class).single();
        if (!schema.equals(current)) {
            return State.CONFLICT;
        }
        boolean history = db.sql("""
                SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_tables
                 WHERE schemaname = :schema AND tablename = 'flyway_schema_history')
                """).param("schema", schema).query(Boolean.class).single();
        if (!history) {
            boolean occupied = db.sql("""
                    SELECT EXISTS (
                        SELECT 1 FROM pg_catalog.pg_class WHERE relnamespace = current_schema()::regnamespace
                        UNION ALL SELECT 1 FROM pg_catalog.pg_proc WHERE pronamespace = current_schema()::regnamespace
                        UNION ALL SELECT 1 FROM pg_catalog.pg_type WHERE typnamespace = current_schema()::regnamespace
                    )
                    """).query(Boolean.class).single();
            return occupied ? State.CONFLICT : State.EMPTY;
        }
        if (!flyway.validateWithResult().validationSuccessful) {
            return State.CONFLICT;
        }
        var info = flyway.info();
        if (info.current() == null) {
            return State.CONFLICT;
        }
        boolean pending = info.pending().length != 0;
        boolean accounts = db.sql("SELECT EXISTS (SELECT 1 FROM admin_user)").query(Boolean.class).single();
        // 권한 그룹을 넣기 전 중단된 최초 설치만 이어간다. 계정이 존재하면 운영 DB로 간주해 추측하지 않는다.
        if (info.current().getVersion().compareTo(MigrationVersion.fromVersion("0.003")) < 0) {
            return pending && !accounts && !db.sql("SELECT EXISTS (SELECT 1 FROM admin_role)").query(Boolean.class).single()
                    ? State.NEEDS_MIGRATION : State.CONFLICT;
        }
        // 환경을 잘못 지정한 설치가 다른 환경의 계정이나 권한을 추가하면 안 된다.
        long groups = db.sql("""
                SELECT count(*) FROM admin_role
                 WHERE environment = :environment AND role_code IN ('ADMIN','OPS','DEV')
                """).param("environment", environment.name()).query(Long.class).single();
        if (groups != 3) {
            return State.CONFLICT;
        }
        // 업그레이드 여부보다 환경을 먼저 확인해야 다른 환경의 스키마에 변경을 적용하지 않는다.
        if (!accounts) {
            if (info.current().getVersion().compareTo(MigrationVersion.fromVersion("0.007")) >= 0
                    && db.sql("SELECT EXISTS (SELECT 1 FROM system_setting WHERE setting_key = 'admin.authentication')")
                        .query(Boolean.class).single()) {
                return State.CONFLICT;
            }
            return pending ? State.NEEDS_MIGRATION : State.NEEDS_ADMIN;
        }
        boolean administrator = db.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM admin_user_role ur JOIN admin_role r ON r.role_id = ur.role_id
                     WHERE r.environment = :environment AND r.role_code = 'ADMIN'
                )
                """).param("environment", environment.name()).query(Boolean.class).single();
        if (!administrator) return State.CONFLICT;
        return pending ? State.UPGRADE_REQUIRED : State.INSTALLED;
    }
}
