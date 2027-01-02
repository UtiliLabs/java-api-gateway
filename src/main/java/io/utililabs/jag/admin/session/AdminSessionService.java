package io.utililabs.jag.admin.session;

import io.utililabs.jag.shared.JdbcRows;
import static java.util.Objects.requireNonNull;
import io.javacryptokit.security.Digests;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.shared.SafeFailure;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 관리자 세션의 DB 권위 판정과 발급·폐기를 맡는다. 세션 원문과 CSRF 토큰은 저장하거나 로그에 출력하지 않는다.
 * 정상 세션은 8시간, 추가 인증을 기다리는 제한 세션은 5분, 사용하지 않은 세션은 30분 뒤에 끝난다.
 */
public final class AdminSessionService {
    /** 선택 설치가 명시된 경우에만 참이다. 설정 누락·인증 수단 초기화·기등록은 모두 필수로 판정한다. */
    private static final String OPTIONAL = """
            NOT u.mfa_enabled AND NOT u.mfa_reenroll AND EXISTS (
                SELECT 1 FROM system_setting WHERE setting_key = 'admin.authentication'
                 AND safe_value ->> 'mfa' = 'OPTIONAL')
            """;
    private static final String LIVE = """
              FROM admin_user u JOIN admin_session s ON s.user_id = u.user_id
             WHERE s.session_hash = :hash AND s.kind = 'SESSION' AND s.csrf_hash = :csrf
               AND s.revoked_at IS NULL AND s.auth_epoch = u.auth_epoch
               AND (NOT s.password_only OR (%s))
               AND s.expires_at > clock_timestamp() AND s.last_seen > clock_timestamp() - interval '30 minutes'
               AND u.state = 'ACTIVE' AND u.enabled AND (u.locked_until IS NULL OR u.locked_until <= clock_timestamp())
            """.formatted(OPTIONAL);
    private final JdbcClient db;

    /** 호출자가 인증 트랜잭션에 사용하는 DB 접근기를 공유한다. */
    public AdminSessionService(JdbcClient db) {
        this.db = db;
    }

    /** 세션·CSRF·설정 링크·복구 코드의 조회용 다이제스트를 반환한다. 비어 있거나 너무 긴 값은 거절한다. */
    public static byte[] hash(String token) {
        if (token == null || token.isEmpty() || token.length() > 512) {
            throw SafeFailure.unauthenticated();
        }
        return Digests.sha256(token.getBytes(StandardCharsets.UTF_8));
    }

    /** 인증 트랜잭션이 계정 행을 잠근 뒤 해당 사용자가 등록 절차를 생략할 수 있는지 확인한다. */
    public boolean allowsPasswordOnly(UUID user) {
        return db.sql("SELECT " + OPTIONAL + " FROM admin_user u WHERE user_id = :user")
                .param("user", user).query(Boolean.class).single();
    }

    /** 발급 값을 바꿀 때마다 이전 세션을 폐기한다. 제한 세션은 짧은 만료를 갖고 관리 권한을 얻지 못한다. */
    public Ticket issue(UUID user, String csrf, Proof proof, boolean limited, SessionDevice device) {
        if (proof == Proof.PENDING && !limited || proof == Proof.PASSWORD_ONLY && limited) {
            throw SafeFailure.unauthenticated();
        }
        UUID id = UUID.randomUUID();
        String raw = MfaProtection.newToken();
        int count = db.sql(requireNonNull("""
                INSERT INTO admin_session (session_id, session_hash, user_id, kind, issued_at, expires_at,
                                           last_seen, auth_epoch, mfa_verified, csrf_hash, password_only, device_label)
                SELECT :id, :hash, user_id, 'SESSION', clock_timestamp(),
                       clock_timestamp() + CASE WHEN :limited THEN interval '5 minutes' ELSE interval '8 hours' END,
                       clock_timestamp(), auth_epoch, :verified, :csrf, :passwordOnly, :device
                  FROM admin_user u WHERE user_id = :user AND enabled AND state = 'ACTIVE'
                   AND (NOT :passwordOnly OR ((%s) AND password_hash IS NOT NULL
                            AND (password_expires_at IS NULL OR password_expires_at > clock_timestamp())))
                """.formatted(OPTIONAL))).param("id", id).param("hash", hash(raw)).param("user", user)
                .param("limited", limited).param("verified", proof == Proof.MFA).param("csrf", hash(csrf))
                .param("passwordOnly", proof == Proof.PASSWORD_ONLY).param("device", device.label()).update();
        if (count != 1) {
            throw SafeFailure.unauthenticated();
        }
        return new Ticket(id, raw);
    }

    /**
     * 보안 필터가 업무 처리 전에 세션을 확인한다. 잠금 없이 한 번 읽고 마지막 사용 시각은 30초에 한 번만 쓴다.
     * 여기서 통과해도 변경 권한은 생기지 않으며 실행 트랜잭션이 {@link #current}로 다시 확인한다.
     */
    public Optional<Subject> authenticate(SessionCredential credential) {
        var found = subject(credential, "");
        found.ifPresent(subject -> db.sql("""
                UPDATE admin_session SET last_seen = clock_timestamp()
                 WHERE session_id = :id AND revoked_at IS NULL AND last_seen < clock_timestamp() - interval '30 seconds'
                """).param("id", subject.session()).update());
        return found;
    }

    /**
     * 실행 트랜잭션 안에서 세션·보안 세대·계정 상태를 다시 확인한다. 잠금을 잡으면 변경이 끝날 때까지 회수와 엇갈리지 않는다.
     * 추가 인증이 끝났는지는 호출자가 {@link Subject#complete()}로 판정한다.
     */
    public Subject current(SessionCredential credential, Hold hold) {
        requireTransaction();
        return subject(credential, hold.clause).orElseThrow(SafeFailure::unauthenticated);
    }

    private Optional<Subject> subject(SessionCredential credential, String lock) {
        return JdbcRows.optional(db.sql("""
                SELECT s.session_id, u.user_id, u.login_id, u.mfa_enabled, s.mfa_verified,
                       COALESCE(u.password_expires_at <= clock_timestamp(), false) AS expired, s.password_only
                """ + LIVE + lock).param("hash", credential.session()).param("csrf", credential.csrf())
                .<Subject>query((r, _) -> new Subject(r.getObject(1, UUID.class), r.getObject(2, UUID.class),
                        r.getString(3), r.getBoolean(4), r.getBoolean(5), r.getBoolean(6), r.getBoolean(7))));
    }

    /** 계정 잠금 안에서 신규 등록 QR로 대체된 제한 세션만 폐기한다. 비밀번호 설정 링크는 유지한다. */
    public void revokeOtherPending(UUID user, UUID current) {
        requireTransaction();
        db.sql("""
                UPDATE admin_session SET revoked_at = clock_timestamp()
                 WHERE user_id = :user AND kind = 'SESSION' AND session_id <> :current
                   AND NOT mfa_verified AND NOT password_only AND revoked_at IS NULL
                """).param("user", user).param("current", current).update();
    }

    /** 확인이 끝난 단일 세션을 현재 트랜잭션에서 폐기한다. 중복 폐기는 무시한다. */
    public void revoke(UUID id) {
        db.sql("UPDATE admin_session SET revoked_at = clock_timestamp() WHERE session_id = :id AND revoked_at IS NULL")
                .param("id", id).update();
    }

    /** 본인의 살아 있는 다른 세션 하나를 끝낸다. 남의 세션이거나 이미 끝났으면 false다. */
    public boolean revokeOwned(UUID user, UUID id) {
        return db.sql("""
                UPDATE admin_session SET revoked_at = clock_timestamp()
                 WHERE session_id = :id AND user_id = :user AND kind = 'SESSION' AND revoked_at IS NULL
                   AND (mfa_verified OR password_only) AND expires_at > clock_timestamp()
                   AND last_seen > clock_timestamp() - interval '30 minutes'
                   AND auth_epoch = (SELECT auth_epoch FROM admin_user WHERE user_id = :user)
                """).param("id", id).param("user", user).update() == 1;
    }

    /** 자격 변경 후 행 잠금을 유지한 채 계정의 모든 세션과 설정 링크를 폐기한다. 끝낸 로그인 세션 수를 돌려준다. */
    public int revokeAll(UUID user) {
        db.sql("""
                UPDATE admin_session SET revoked_at = clock_timestamp()
                 WHERE user_id = :user AND kind = 'RESET' AND revoked_at IS NULL
                """).param("user", user).update();
        return revokeLogins(user);
    }

    /** 접속 종료 조치는 로그인 세션에만 적용하고 미사용 비밀번호 설정 링크를 보존한다. */
    public int revokeLogins(UUID user) {
        return db.sql("""
                UPDATE admin_session SET revoked_at = clock_timestamp()
                 WHERE user_id = :user AND kind = 'SESSION' AND revoked_at IS NULL
                """).param("user", user).update();
    }

    /**
     * 그룹에 배정된 모든 계정의 로그인 세션을 끝낸다. 권한이 바뀐 화면을 계속 쓰지 않게 하기 위해서다.
     * 로그인하지 않은 계정은 건드리지 않아 아직 쓰지 않은 설정 링크가 유지된다. 끝낸 세션 수를 돌려준다.
     */
    public int revokeMembers(UUID role) {
        db.sql("""
                UPDATE admin_user u SET auth_epoch = auth_epoch + 1
                 WHERE u.user_id IN (SELECT user_id FROM admin_user_role WHERE role_id = :role)
                   AND EXISTS (SELECT 1 FROM admin_session s
                                WHERE s.user_id = u.user_id AND s.kind = 'SESSION' AND s.revoked_at IS NULL)
                """).param("role", role).update();
        return db.sql("""
                UPDATE admin_session SET revoked_at = clock_timestamp()
                 WHERE user_id IN (SELECT user_id FROM admin_user_role WHERE role_id = :role)
                   AND kind = 'SESSION' AND revoked_at IS NULL
                """).param("role", role).update();
    }

    /** 인증을 마친 살아 있는 세션을 최근 사용 순으로 읽는다. 다른 계정의 세션은 조회하지 않는다. */
    public List<LiveSession> live(UUID user) {
        return db.sql(requireNonNull("""
                SELECT s.session_id, s.issued_at, s.last_seen, s.device_label
                  FROM admin_session s JOIN admin_user u ON u.user_id = s.user_id
                 WHERE s.user_id = :user AND s.kind = 'SESSION' AND s.revoked_at IS NULL
                   AND (s.mfa_verified OR (s.password_only AND (%s)))
                   AND s.auth_epoch = u.auth_epoch AND s.expires_at > clock_timestamp()
                   AND s.last_seen > clock_timestamp() - interval '30 minutes'
                 ORDER BY s.last_seen DESC, s.session_id LIMIT 100
                """.formatted(OPTIONAL))).param("user", user)
                .query((r, _) -> new LiveSession(r.getObject(1, UUID.class),
                        JdbcRows.required(r, 2, OffsetDateTime.class).toInstant(), JdbcRows.required(r, 3, OffsetDateTime.class).toInstant(),
                        r.getString("device_label")))
                .list();
    }

    private static void requireTransaction() {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("세션 권위 확인과 변경은 같은 트랜잭션에서 실행해야 합니다.");
        }
    }

    /** 비밀번호를 정할 수 있는 일회용 링크 토큰을 만든다. 이전 링크는 폐기하고 30분 동안만 유효하다. */
    public String issueSetup(UUID user) {
        requireTransaction();
        // 동시 재발급도 계정 → 링크 순서로 잠가 마지막에 발급한 한 건만 유효하게 한다.
        db.sql("SELECT user_id FROM admin_user WHERE user_id = :user AND enabled AND state = 'ACTIVE' FOR UPDATE")
                .param("user", user).query(UUID.class).optional().orElseThrow(SafeFailure::conflict);
        db.sql("""
                UPDATE admin_session SET revoked_at = clock_timestamp()
                 WHERE user_id = :user AND kind = 'RESET' AND revoked_at IS NULL
                """).param("user", user).update();
        String raw = MfaProtection.newToken();
        db.sql("""
                INSERT INTO admin_session (session_id, session_hash, user_id, kind, purpose, issued_at, expires_at, auth_epoch)
                SELECT :id, :hash, user_id, 'RESET', 'PASSWORD', clock_timestamp(),
                       clock_timestamp() + interval '30 minutes', auth_epoch
                  FROM admin_user WHERE user_id = :user
                """).param("id", UUID.randomUUID()).param("hash", hash(raw)).param("user", user).update();
        return raw;
    }

    /** 아직 쓸 수 있는 설정 링크의 계정을 읽는다. 링크를 소비하지 않으므로 이것만으로 비밀번호를 바꿀 수 없다. */
    public Optional<UUID> pendingSetup(String raw) {
        return JdbcRows.optional(db.sql("""
                SELECT u.user_id FROM admin_user u JOIN admin_session s ON s.user_id = u.user_id
                 WHERE s.session_hash = :hash AND s.kind = 'RESET' AND s.purpose = 'PASSWORD'
                   AND s.consumed_at IS NULL AND s.revoked_at IS NULL AND s.expires_at > clock_timestamp()
                   AND s.auth_epoch = u.auth_epoch AND u.enabled AND u.state = 'ACTIVE'
                """).param("hash", hash(raw)).query(UUID.class));
    }

    /**
     * 링크를 한 번만 소비한다. 계정을 먼저 잠그고 발급 이후 계정 상태가 바뀌지 않았는지 확인한다.
     * 만료·재사용·중지 계정을 구별하지 않고 비어 있는 결과를 돌려준다.
     */
    public Optional<UUID> consumeSetup(String raw) {
        requireTransaction();
        byte[] hash = hash(raw);
        Optional<UUID> user = JdbcRows.optional(db.sql("""
                SELECT u.user_id FROM admin_user u JOIN admin_session s ON s.user_id = u.user_id
                 WHERE s.session_hash = :hash AND s.kind = 'RESET' AND s.purpose = 'PASSWORD'
                   AND s.consumed_at IS NULL AND s.revoked_at IS NULL AND s.expires_at > clock_timestamp()
                   AND s.auth_epoch = u.auth_epoch AND u.enabled AND u.state = 'ACTIVE'
                 FOR UPDATE OF u
                """).param("hash", hash).query(UUID.class));
        if (user.isEmpty()) {
            return user;
        }
        int consumed = db.sql("""
                UPDATE admin_session s SET consumed_at = clock_timestamp()
                  FROM admin_user u
                 WHERE u.user_id = :user AND s.user_id = u.user_id AND s.auth_epoch = u.auth_epoch
                   AND u.enabled AND u.state = 'ACTIVE' AND s.kind = 'RESET' AND s.purpose = 'PASSWORD'
                   AND s.session_hash = :hash AND s.consumed_at IS NULL AND s.revoked_at IS NULL
                   AND s.expires_at > clock_timestamp()
                """).param("user", user.get()).param("hash", hash).update();
        return consumed == 1 ? user : Optional.empty();
    }

    /** 실행 중 계정 행을 잡는 강도다. */
    public enum Hold {
        /** 읽기 전용 조회. */
        NONE(""),
        /** 다른 대상을 바꾸는 동안 본인 권한의 회수를 기다리게 한다. */
        SHARE(" FOR SHARE OF u, s"),
        /** 본인 계정 자체를 바꾼다. */
        UPDATE(" FOR UPDATE OF u, s");

        private final String clause;

        Hold(String clause) {
            this.clause = clause;
        }
    }

    /** 제한 단계, 실제 추가 인증, 설치 정책이 허용한 비밀번호 단독 인증을 구별한다. */
    public enum Proof { PENDING, MFA, PASSWORD_ONLY }

    /** 요청 트랜잭션 내부에서만 유효한 인증 결과다. */
    public record Subject(UUID session, UUID user, String login, boolean enrolled, boolean verified, boolean expired,
                          boolean passwordOnly) {
        /** 정상 관리 API에 필요한 MFA와 비밀번호 변경이 모두 끝났는지 확인한다. */
        public boolean complete() {
            return !expired && (enrolled && verified && !passwordOnly || !enrolled && !verified && passwordOnly);
        }
    }

    /** 내 계정 화면에 보일 접속 세션이다. 토큰은 포함하지 않는다. */
    public record LiveSession(UUID id, Instant connectedAt, Instant lastActive, String device) {}

    /** 원문은 보안 쿠키를 만들 때만 읽는다. */
    public record Ticket(UUID id, String raw) {
        /** 원문이 진단 출력에 포함되지 않게 한다. */
        @Override
        public String toString() {
            return "Ticket[protected]";
        }
    }
}
