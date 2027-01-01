package io.utililabs.jag.admin.identity.account;

import java.util.UUID;

import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.shared.ManagementActor;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 다른 관리자의 계정을 다뤄도 되는지 판정한다. 그룹 이름이 아니라 실효 권한 집합의 포함 관계로 본다.
 * 더 넓은 권한을 가진 계정의 비밀번호를 초기화해 그 권한을 얻는 일과, 관리자가 한 명도 남지 않는 일을 막는다.
 */
final class AdminAccountAuthority {
    static final String BEYOND = "내 권한보다 넓은 권한을 가진 계정입니다. 시스템 관리자만 바꿀 수 있습니다.";
    /** 만료일이 정해진 관리자만 남으면 그날 이후 아무도 들어올 수 없으므로 상시 배정만 센다. */
    private static final String STANDING = """
            SELECT EXISTS (SELECT 1 FROM admin_user u JOIN admin_user_role ur ON ur.user_id = u.user_id
                             JOIN admin_role r ON r.role_id = ur.role_id
                            WHERE r.role_code = 'ADMIN' AND r.environment = :env AND r.enabled AND r.state = 'ACTIVE'
                              AND ur.scope_type = 'ALL' AND ur.valid_from <= CURRENT_TIMESTAMP AND ur.valid_to IS NULL
                              AND u.enabled AND u.state = 'ACTIVE' AND
            """;
    private final JdbcClient db;
    private final AdminAccessQuery access;
    private final String environment;

    AdminAccountAuthority(JdbcClient db, AdminAccessQuery access, String environment) {
        this.db = db;
        this.access = access;
        this.environment = environment;
    }

    /** 대상에게 배정된 그룹이 모두 요청자의 권한 안에 있는지 확인한다. 아직 시작하지 않은 배정도 포함한다. */
    boolean covers(ManagementActor actor, UUID target) {
        return !db.sql("""
                SELECT EXISTS (SELECT 1 FROM admin_user_role ur JOIN admin_role_permission p ON p.role_id = ur.role_id
                                WHERE ur.user_id = :target AND (ur.valid_to IS NULL OR ur.valid_to > CURRENT_TIMESTAMP)
                                  AND p.scope_kind = 'ALL' AND p.scope_ref IS NULL
                                GROUP BY ur.role_id, p.action_code
                               HAVING bool_and(p.effect = 'ALLOW') AND NOT p.action_code = ANY(:mine))
                """).param("target", target).param("mine", mine(actor)).query(Boolean.class).single();
    }

    /** 요청자가 줄 수 있는 그룹인지 확인한다. */
    boolean assignable(ManagementActor actor, UUID role) {
        return access.granted(actor.userId()).containsAll(access.grantedBy(role));
    }

    /** 이 계정을 잃으면 상시 시스템 관리자가 남지 않는지 확인한다. 비밀번호를 정하지 않은 계정은 남는 관리자로 세지 않는다. */
    boolean lastAdministrator(UUID user) {
        return standing("u.user_id = :user)", user) && !standing("u.user_id <> :user AND u.password_hash IS NOT NULL)", user);
    }

    private boolean standing(String condition, UUID user) {
        return db.sql(STANDING + condition).param("env", environment).param("user", user).query(Boolean.class).single();
    }

    private String[] mine(ManagementActor actor) {
        return access.granted(actor.userId()).toArray(String[]::new);
    }
}
