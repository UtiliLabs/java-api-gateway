package io.utililabs.jag.admin.identity.infrastructure;

import io.utililabs.jag.shared.JdbcRows;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 인증 전용 계정 조회·잠금과 변경을 수행한다. 트랜잭션과 감사의 소유자는 인증 서비스다. */
public final class JdbcAdminAccountRepository {
    private final JdbcClient db;

    /** 계정 변경과 감사에 같은 DB 연결을 사용하는 접근기를 주입한다. */
    public JdbcAdminAccountRepository(JdbcClient db) {
        this.db = db;
    }

    /** 비용이 큰 비밀번호 검증 전에 잠금 없이 인증 대상을 조회한다. 없는 계정은 빈 값으로 반환한다. */
    public Optional<LoginAccount> findLogin(String login) {
        return JdbcRows.optional(db.sql("""
                SELECT user_id, password_hash, enabled AND state = 'ACTIVE'
                       AND (locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP) AS available,
                       mfa_enabled, COALESCE(password_expires_at <= CURRENT_TIMESTAMP, false) AS expired
                  FROM admin_user WHERE login_id = :login
                """).param("login", login).<LoginAccount>query((r, _) -> new LoginAccount(r.getObject(1, UUID.class),
                r.getString(2), r.getBoolean(3), r.getBoolean(4), r.getBoolean(5))));
    }

    /** 검증 중 상태가 바뀐 계정을 거부하고 유효한 계정은 트랜잭션 종료까지 잠근다. */
    public Optional<LoginAccount> lockUnchanged(LoginAccount user) {
        return JdbcRows.optional(db.sql("""
                SELECT mfa_enabled, COALESCE(password_expires_at <= CURRENT_TIMESTAMP, false)
                  FROM admin_user WHERE user_id = :id AND password_hash = :hash
                   AND enabled AND state = 'ACTIVE'
                   AND (locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP)
                 FOR UPDATE
                """).param("id", user.id()).param("hash", user.hash())
                .<LoginAccount>query((r, _) -> new LoginAccount(user.id(), null, true, r.getBoolean(1), r.getBoolean(2))));
    }

    /** 비교할 현재 검증값이다. 초기화된 계정은 null이며 어떤 비밀번호와도 일치하지 않는다. */
    public String passwordHash(UUID user) {
        return db.sql("SELECT password_hash FROM admin_user WHERE user_id = :id")
                .param("id", user).query((r, _) -> Optional.ofNullable(r.getString(1))).single().orElse(null);
    }

    /** 새 해시와 만료 시각을 반영하고 모든 기존 인증 세대를 무효화한다. */
    public void changePassword(UUID user, String encoded) {
        db.sql("""
                UPDATE admin_user SET password_hash = :hash, password_changed_at = CURRENT_TIMESTAMP,
                       password_expires_at = CURRENT_TIMESTAMP + interval '90 days',
                       auth_epoch = auth_epoch + 1, failed_count = 0, locked_until = NULL,
                       updated_at = CURRENT_TIMESTAMP, updated_by = :id
                 WHERE user_id = :id
                """).param("hash", encoded).param("id", user).update();
    }

    /** 모든 인증 단계를 마쳤을 때만 잠금과 실패 횟수를 초기화한다. */
    public void recordSuccess(UUID user) {
        db.sql("""
                UPDATE admin_user SET failed_count = 0, locked_until = NULL, last_login_at = CURRENT_TIMESTAMP
                 WHERE user_id = :id
                """).param("id", user).update();
    }

    /**
     * 실패 횟수를 원자적으로 올리고 다섯 번째 실패에서 15분 동안 잠근다. 이미 잠긴 계정은 기간을 늘리지 않고 false를 돌려준다.
     * 잠기지 않은 계정에서만 참이므로 한 계정의 실패 기록은 잠금 주기마다 다섯 건을 넘지 않는다.
     */
    public boolean recordFailure(UUID user) {
        return db.sql("""
                UPDATE admin_user SET
                    failed_count = CASE WHEN locked_until IS NOT NULL THEN 1 ELSE failed_count + 1 END,
                    locked_until = CASE WHEN locked_until IS NULL AND failed_count >= 4
                                        THEN CURRENT_TIMESTAMP + interval '15 minutes' END
                 WHERE user_id = :id AND (locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP)
                """).param("id", user).update() == 1;
    }

    /** 계정의 로그인 ID다. 비밀번호에 ID가 들어 있는지 검사할 때 쓴다. */
    public String login(UUID user) {
        return db.sql("SELECT login_id FROM admin_user WHERE user_id = :id").param("id", user).query(String.class).single();
    }

    /** 화면 표시 이름의 보호 값이다. 이름을 등록하지 않은 계정은 null이다. */
    public byte[] protectedName(UUID user) {
        return db.sql("SELECT employee_name_enc FROM admin_user WHERE user_id = :id").param("id", user)
                .query((r, _) -> new Protected(r.getBytes(1))).single().value();
    }

    private record Protected(byte[] value) {}

    /** 비밀번호 검증 중에만 사용하는 내부 조회 결과. */
    public record LoginAccount(UUID id, String hash, boolean available, boolean enrolled, boolean expired) {
        /** 계정의 인증 정보를 로그에 노출하지 않는다. */
        @Override
        public String toString() {
            return "LoginAccount[protected]";
        }
    }
}
