package io.utililabs.jag.admin.identity.mfa;

import org.jspecify.annotations.Nullable;
import static java.util.Objects.requireNonNull;
import io.utililabs.jag.admin.session.AdminSessionService.Subject;
import io.utililabs.jag.keymaterial.MfaProtection;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.SqlArrayValue;

/**
 * 추가 인증 수단의 등록·확인·교체를 맡는다. 계정 행을 잠근 트랜잭션 안에서만 호출하고 세션 발급·감사와 함께 확정한다.
 * 인증 코드와 복구 코드는 한 번만 쓸 수 있다. 실패 횟수 기록은 호출자의 책임이다.
 */
public final class AdminMfaService {
    private static final int RECOVERY_CODES = 8;
    private final JdbcClient db;
    private final MfaProtection mfa;

    /** 보호 키는 관리 노드를 조립할 때 한 번만 불러온다. */
    public AdminMfaService(JdbcClient db, MfaProtection mfa) {
        this.db = db;
        this.mfa = mfa;
    }

    /** 아직 등록하지 않은 계정의 등록 정보를 현재 제한 세션에 묶고 QR용 주소를 한 번 돌려준다. */
    public String enroll(UUID user, String login, UUID session) {
        var pending = mfa.enroll(user, login, session);
        db.sql("UPDATE admin_user SET mfa_secret_enc = :secret WHERE user_id = :id AND NOT mfa_enabled")
                .param("secret", pending.cipher()).param("id", user).update();
        return pending.uri();
    }

    /** 최초 등록 중인 코드를 확인하고 맞으면 활성화한다. 한 번만 보여 줄 복구 코드를 돌려주고, 틀리면 비어 있다. */
    public Optional<List<String>> register(Subject subject, String code) {
        byte[] pending = secret(subject.user());
        var step = mfa.verify(pending, subject.user(), subject.session(), code, Instant.now());
        return step.isEmpty() ? Optional.empty()
                : Optional.of(activate(subject.user(), subject.session(), pending, step.getAsLong()));
    }

    /** 등록된 인증 코드를 확인한다. 이미 쓴 시간대의 코드는 다시 쓸 수 없다. */
    public boolean verifyCode(UUID user, String code) {
        var step = mfa.verify(secret(user), user, null, code, Instant.now());
        return step.isPresent() && db.sql("""
                UPDATE admin_user SET mfa_last_step = :step
                 WHERE user_id = :id AND mfa_enabled AND (mfa_last_step IS NULL OR mfa_last_step < :step)
                """).param("step", step.getAsLong()).param("id", user).update() == 1;
    }

    /** 복구 코드를 확인하고 즉시 없앤다. 형식이 틀린 입력도 같은 결과로 돌려준다. */
    public boolean consumeRecovery(UUID user, String code) {
        return RecoveryCode.digest(code).map(hash -> db.sql("""
                UPDATE admin_user SET recovery_hashes = array_remove(recovery_hashes, :hash)
                 WHERE user_id = :id AND mfa_enabled AND :hash = ANY(recovery_hashes)
                """).param("hash", hash).param("id", user).update() == 1).orElse(false);
    }

    /**
     * 사용 중인 수단을 바꿀 새 등록 정보를 만든다. 암호문은 현재 세션에 묶어 화면에 맡기고 DB는 바꾸지 않으므로
     * 새 코드를 확인하기 전까지 기존 수단이 그대로 유효하다.
     */
    public Replacement prepare(Subject subject) {
        var pending = mfa.enroll(subject.user(), subject.login(), subject.session());
        return new Replacement(pending.uri(), Base64.getUrlEncoder().withoutPadding().encodeToString(pending.cipher()));
    }

    /** 새 코드가 맞으면 수단과 복구 코드를 함께 바꾼다. 다른 세션에서 만든 등록 정보나 틀린 코드는 비어 있다. */
    public Optional<List<String>> replace(Subject subject, String pending, String code) {
        byte[] cipher;
        try {
            cipher = Base64.getUrlDecoder().decode(pending);
        } catch (IllegalArgumentException invalid) {
            return Optional.empty();
        }
        try {
            var step = mfa.verify(cipher, subject.user(), subject.session(), code, Instant.now());
            return step.isEmpty() ? Optional.empty()
                    : Optional.of(activate(subject.user(), subject.session(), cipher, step.getAsLong()));
        } catch (IllegalStateException tampered) {
            // 세션·사용자가 다르거나 변조된 값이다. 키 장애와 구별해도 화면이 할 일은 같다.
            return Optional.empty();
        }
    }

    /** 관리자가 초기화하면 기존 수단과 복구 코드를 모두 지운다. 다음 로그인에서 새로 등록한다. */
    public void reset(UUID user) {
        db.sql("""
                UPDATE admin_user SET mfa_enabled = false, mfa_reenroll = true, mfa_secret_enc = NULL, mfa_last_step = NULL,
                       recovery_hashes = NULL
                 WHERE user_id = :id
                """).param("id", user).update();
    }

    private byte[] secret(UUID user) {
        return db.sql("SELECT mfa_secret_enc FROM admin_user WHERE user_id = :id").param("id", user)
                .query(byte[].class).single();
    }

    private List<String> activate(UUID user, UUID session, byte[] pending, long step) {
        List<String> codes = IntStream.range(0, RECOVERY_CODES).mapToObj(_ -> RecoveryCode.generate()).toList();
        byte[][] hashes = codes.stream().map(code -> RecoveryCode.digest(code).orElseThrow()).toArray(byte[][]::new);
        // 세대를 올려 이전 수단으로 만든 세션을 모두 무효로 한다.
        db.sql("""
                UPDATE admin_user SET mfa_secret_enc = :cipher, mfa_enabled = true, mfa_reenroll = false, mfa_last_step = :step,
                       recovery_hashes = :hashes, auth_epoch = auth_epoch + 1, failed_count = 0, locked_until = NULL
                 WHERE user_id = :id
                """).param("cipher", mfa.activate(pending, user, session)).param("step", step)
                // JDBC가 byte[][]를 단일 바이너리나 2차원 숫자 배열로 추론하지 않도록 원소 타입을 지정한다.
                .param("hashes", new SqlArrayValue("bytea", requireNonNull((@Nullable Object[]) hashes))).param("id", user).update();
        return codes;
    }

    /** 교체 중인 등록 정보다. 주소는 한 번만 보이고 확인 값은 같은 세션에서만 쓸 수 있다. */
    public record Replacement(String uri, String pending) {
        /** 등록 주소가 진단 출력에 포함되지 않게 한다. */
        @Override
        public String toString() {
            return "Replacement[protected]";
        }
    }
}
