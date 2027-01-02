package io.utililabs.jag.admin;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.admin.identity.password.AdminPasswordEncoder;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import java.util.Arrays;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 설치 잠금을 소유한 CLI에서만 호출한다. 최초 계정·관리자 그룹 부여·필수 감사를 하나로 확정한다.
 * 기존 계정에는 암호 재설정이나 재활성화를 수행하지 않는다. 웹 요청의 계정 복구에 사용하지 않는다.
 */
public final class FirstAdministrator {
    private static final String INITIAL_LOGIN = "admin";
    private final JdbcClient jdbc;
    private final AdministrationAudit audit;
    private final TransactionTemplate transaction;
    private final AdminPasswordEncoder passwords = new AdminPasswordEncoder();

    /** 설치 전용 연결을 받는다. 연결 원천은 호출자가 종료한다. */
    public FirstAdministrator(@NonNull DataSource installation) {
        jdbc = JdbcClient.create(installation);
        audit = new AdministrationAudit(jdbc);
        transaction = new TransactionTemplate(new JdbcTransactionManager(installation));
        transaction.setTimeout(15);
    }

    /**
     * 최초 설치가 확정된 환경에서만 호출한다. 최초 암호는 계정 코드와 같되 즉시 만료시킨다.
     * 기존 계정 또는 관리자 그룹 이상이 있으면 전부 취소한다. 최초 암호를 DB·SQL·출력에 넣지 않는다.
     *
     * @param optionalMfa 선택 설치를 명시한 경우에만 참이다
     * @param handover 메일 대신 본인 확인 후 직접 전달하는 설치인지
     * @param alongside 같은 트랜잭션에서 함께 확정할 설치 표시. 없으면 아무 일도 하지 않는 작업을 준다
     */
    public void create(DeploymentEnvironment environment, boolean optionalMfa, boolean handover, Runnable alongside) {
        char[] initial = INITIAL_LOGIN.toCharArray();
        try {
            // 메모리 비용이 큰 연산은 DB 행을 잠그기 전에 끝낸다.
            String encoded = passwords.encode(initial);
            transaction.executeWithoutResult(_ -> {
                insertAdministrator(environment, encoded, optionalMfa, handover);
                alongside.run();
            });
        } finally {
            Arrays.fill(initial, '\0');
        }
    }

    private void insertAdministrator(DeploymentEnvironment environment, String encoded, boolean optionalMfa, boolean handover) {
        UUID id = UUID.randomUUID();
        // 일반 사용자 등록과 경합해도 설치용 관리자가 뒤늦게 추가되지 않게 한다.
        jdbc.sql("LOCK TABLE admin_user IN SHARE ROW EXCLUSIVE MODE").update();
        int created = jdbc.sql("""
                INSERT INTO admin_user
                    (user_id, login_id, password_hash, enabled, state, password_changed_at, password_expires_at)
                SELECT :id, :login, :hash, true, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                 WHERE NOT EXISTS (SELECT 1 FROM admin_user)
                """)
                .param("id", id).param("login", INITIAL_LOGIN).param("hash", encoded).update();
        if (created != 1) {
            throw new IllegalStateException("기존 계정이 있어 초기 관리자를 생성할 수 없습니다.");
        }
        int granted = jdbc.sql("""
                INSERT INTO admin_user_role (assignment_id, user_id, role_id, scope_type, valid_from)
                SELECT :assignment, :id, role_id, 'ALL', CURRENT_TIMESTAMP
                  FROM admin_role
                 WHERE role_code = 'ADMIN' AND environment = :env AND enabled AND state = 'ACTIVE'
                """)
                .param("assignment", UUID.randomUUID()).param("id", id)
                .param("env", environment.name()).update();
        if (granted != 1) {
            throw new IllegalStateException("관리자 그룹 상태를 확인하십시오.");
        }
        String mfa = optionalMfa ? "OPTIONAL" : "REQUIRED";
        String channel = handover ? "HANDOVER" : "EMAIL";
        jdbc.sql("""
                INSERT INTO system_setting (setting_key, value_type, safe_value, version)
                VALUES ('admin.authentication', 'JSON',
                        jsonb_build_object('mfa', CAST(:mfa AS text), 'setupLink', CAST(:channel AS text)), 1)
                """).param("mfa", mfa).param("channel", channel).update();
        audit.record(environment.name(), null, UUID.randomUUID().toString(),
                AuditEntry.of(AuditAction.SETUP, "admin-accounts", id, INITIAL_LOGIN).summary("최초 관리자 생성")
                        .change("mfa", null, mfa).change("setupLink", null, channel));
    }
}
