package io.utililabs.jag.admin.identity;

import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import io.utililabs.jag.admin.identity.mfa.AdminMfaService;
import io.utililabs.jag.admin.identity.mfa.AdminMfaService.Replacement;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.AdminSessionService.Subject;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection.Field;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 로그인한 본인의 정보·비밀번호·추가 인증·접속 세션을 다룬다. 다른 계정의 식별자는 받지 않는다.
 * 변경은 모두 본인 비밀번호를 다시 확인하고, 인증 수단이 바뀌면 지금 쓰는 세션까지 모두 끝낸다.
 */
public final class MyAccountService {
    /** 화면과 같은 이메일 형식이다. */
    public static final Pattern EMAIL = Pattern.compile("[^\\s@]+@[^\\s@]+\\.[^\\s@]+");
    /** 숫자를 하나 이상 포함하는 전화번호 형식이다. */
    public static final Pattern PHONE = Pattern.compile("(?=.*[0-9])[0-9+().\\- ]{3,32}");
    private static final String MENU = "account";
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final PersonalDataProtection personal;
    private final AdminAuthenticationService authentication;
    private final AdminMfaService mfa;
    private final AdminSessionService sessions;
    private final AdminAccessQuery access;
    private final AdminLoginFailures failures;
    private final AdministrationAudit audit;

    MyAccountService(ManagementGuard guard, JdbcClient db, PersonalDataProtection personal,
                     AdminAuthenticationService authentication, AdminMfaService mfa, AdminSessionService sessions,
                     AdminAccessQuery access, AdminLoginFailures failures, AdministrationAudit audit) {
        this.guard = guard;
        this.db = db;
        this.personal = personal;
        this.authentication = authentication;
        this.mfa = mfa;
        this.sessions = sessions;
        this.access = access;
        this.failures = failures;
        this.audit = audit;
    }

    /** 서버 인증 주체의 정보만 원문으로 읽는다. 사용자 ID를 입력으로 받지 않는다. */
    public Profile profile() {
        return guard.signedIn(this::profile);
    }

    private Profile profile(ManagementActor actor) {
        UUID user = actor.userId();
        var group = access.primary(user).orElseThrow(SafeFailure::unauthenticated);
        int active = sessions.live(user).size();
        return db.sql("""
                SELECT employee_name_enc, employee_no_enc, org_enc, email_enc, phone_enc, mfa_enabled,
                       last_login_at, password_changed_at, password_expires_at,
                """ + RowRevision.column("u") + " AS revision FROM admin_user u WHERE user_id = :id")
                .param("id", user)
                .query((r, _) -> new Profile(actor.login(),
                        personal.open(Field.NAME, user, r.getBytes(1)),
                        personal.open(Field.EMPLOYEE_NO, user, r.getBytes(2)),
                        personal.open(Field.ORGANIZATION, user, r.getBytes(3)),
                        personal.open(Field.EMAIL, user, r.getBytes(4)),
                        personal.open(Field.PHONE, user, r.getBytes(5)),
                        group.code(), group.name(), r.getBoolean(6), instant(r.getObject(7, OffsetDateTime.class)),
                        instant(r.getObject(8, OffsetDateTime.class)), instant(r.getObject(9, OffsetDateTime.class)),
                        active, r.getLong("revision")))
                .single();
    }

    private static Instant instant(OffsetDateTime time) {
        return time == null ? null : time.toInstant();
    }

    /** 이름과 연락처를 바꾼다. 보내지 않은 연락처는 그대로 두고, null로 보낸 연락처는 지운다. */
    public Profile update(char[] password, InputDocument input, long revision) {
        String name = input.text("name", 80);
        boolean changesEmail = input.has("email");
        String email = input.optionalMatching("email", EMAIL, 254, "이메일 형식이 올바르지 않습니다.");
        boolean changesPhone = input.has("phone");
        String phone = input.optionalMatching("phone", PHONE, 32, "전화번호는 숫자와 + ( ) . - 로 3~32자 입력하세요.");
        input.finish();
        return guard.confirmed(null, password, actor -> {
            UUID user = actor.userId();
            RowRevision.require(db.sql("SELECT " + RowRevision.column("u") + " FROM admin_user u WHERE user_id = :id")
                    .param("id", user).query(Long.class).single(), revision);
            var entry = AuditEntry.of(AuditAction.SAVE, MENU, user, actor.login()).summary("내 정보 변경");
            entry = store(user, Field.NAME, "employee_name", name, entry);
            if (changesEmail) {
                entry = store(user, Field.EMAIL, "email", email, entry);
            }
            if (changesPhone) {
                entry = store(user, Field.PHONE, "phone", phone, entry);
            }
            db.sql("UPDATE admin_user SET updated_by = :id, updated_at = " + RowRevision.TOUCHED + " WHERE user_id = :id")
                    .param("id", user).update();
            audit.record(actor, entry);
            return profile(actor);
        });
    }

    /** 보호 값과 검색 색인을 함께 바꾼다. 이력에는 원문 없이 바뀐 칸만 남긴다. column은 고정된 열 이름만 받는다. */
    private AuditEntry store(UUID user, Field field, String column, String value, AuditEntry entry) {
        var sealed = personal.seal(field, user, value);
        db.sql("UPDATE admin_user SET " + column + "_enc = :cipher, " + column + "_bidx = :index WHERE user_id = :id")
                .param("cipher", sealed.cipher(), Types.BINARY).param("index", sealed.index(), Types.BINARY)
                .param("id", user).update();
        return entry.change(column, "보호됨", value == null ? "삭제" : "변경됨");
    }

    /** 비밀번호를 바꾸고 모든 세션을 끝낸다. 비용이 큰 계산은 트랜잭션 밖에서 마친다. */
    public void changePassword(Subject subject, char[] current, char[] next, char[] confirmation, String trace) {
        String encoded = authentication.prepare(subject.login(), current, next, confirmation);
        guard.confirmed(null, current, actor -> {
            authentication.replacePassword(actor.userId(), actor.login(), encoded, "비밀번호 변경", trace);
            return true;
        });
    }

    /** 지금 쓰는 추가 인증을 확인한 뒤 새 등록 정보를 한 번 돌려준다. 새 코드를 확인하기 전까지 기존 수단이 유효하다. */
    public Replacement prepareMfa(Subject subject, char[] password, String code, boolean recovery, String trace) {
        Optional<Replacement> prepared = guard.confirmed(null, password, actor ->
                // 선택 설치의 첫 등록은 기존 인증 수단이 없다. 등록 이후 교체에는 기존 코드도 필요하다.
                subject.passwordOnly() || (recovery ? mfa.consumeRecovery(actor.userId(), code) : mfa.verifyCode(actor.userId(), code))
                        ? Optional.of(mfa.prepare(subject)) : Optional.empty());
        return prepared.orElseThrow(() -> wrongCode(subject, trace));
    }

    /** 새 코드가 맞으면 수단을 바꾸고 모든 세션을 끝낸다. 새 복구 코드는 이 응답에서만 볼 수 있다. */
    public List<String> replaceMfa(Subject subject, String pending, String code, String trace) {
        Optional<List<String>> codes = guard.change(null, actor -> {
            var issued = mfa.replace(subject, pending, code);
            if (issued.isPresent()) {
                sessions.revokeAll(actor.userId());
                audit.record(actor, AuditEntry.of(AuditAction.MFA, MENU, actor.userId(), actor.login())
                        .summary(subject.passwordOnly() ? "추가 인증 최초 등록" : "추가 인증 교체"));
            }
            return issued;
        });
        return codes.orElseThrow(() -> wrongCode(subject, trace));
    }

    /** 확인에 실패한 시도는 취소된 변경과 분리해 실패 횟수에 반영한다. */
    private SafeFailure wrongCode(Subject subject, String trace) {
        failures.record(subject.user(), subject.login(), AuditAction.MFA, "AUTH.CODE", trace);
        return SafeFailure.rejected("AUTH.CODE", "코드가 일치하지 않습니다. 새 코드를 확인해 다시 입력하세요.");
    }

    /** 본인의 접속 세션을 최근 사용 순으로 읽는다. */
    public List<Connection> connections() {
        return guard.signedIn(actor -> sessions.live(actor.userId()).stream()
                .<Connection>map(live -> new Connection(live.id(), live.connectedAt(), live.lastActive(),
                        live.id().equals(actor.sessionId()), live.device())).toList());
    }

    /** 본인의 다른 세션 하나를 끝낸다. 지금 쓰는 세션은 로그아웃으로만 끝낸다. */
    public void disconnect(UUID session, char[] password, InputDocument input) {
        String reason = input.note("reason", 500);
        input.finish();
        guard.confirmed(null, password, actor -> {
            if (session.equals(actor.sessionId())) {
                throw SafeFailure.rejected("ACCOUNT.CURRENT_SESSION", "현재 접속은 로그아웃으로 종료하세요.");
            }
            if (!sessions.revokeOwned(actor.userId(), session)) {
                throw SafeFailure.missing();
            }
            audit.record(actor, AuditEntry.of(AuditAction.SESSION, MENU, actor.userId(), actor.login())
                    .summary("다른 접속 종료").reason(reason));
            return true;
        });
    }

    /**
     * 본인 정보다. 본인에게만 원문을 돌려주며 등록하지 않은 항목은 null이다.
     *
     * @param group 대표 권한 그룹 ID
     * @param role 대표 권한 그룹 이름
     * @param sessions 살아 있는 접속 수
     * @param revision 수정할 때 돌려보낼 버전
     */
    public record Profile(String login, String name, String employeeNo, String organization, String email, String phone,
                          String group, String role, boolean mfaEnabled, Instant lastLogin, Instant passwordChangedAt,
                          Instant passwordExpiresAt, int sessions, long revision) {
        /** 프로필에는 본인 원문이 있으므로 진단 출력에서 제외한다. */
        @Override
        public String toString() {
            return "Profile[protected]";
        }
    }

    /** 접속 세션 하나다. 접속 주소와 기기 정보는 수집하지 않는다. */
    public record Connection(UUID id, Instant connectedAt, Instant lastActive, boolean current, String device) {}
}
