package io.utililabs.jag.admin.identity;

import io.utililabs.jag.admin.identity.infrastructure.JdbcAdminAccountRepository;
import io.utililabs.jag.admin.identity.infrastructure.JdbcAdminAccountRepository.LoginAccount;
import io.utililabs.jag.admin.identity.mfa.AdminMfaService;
import io.utililabs.jag.admin.identity.password.AdminPasswordEncoder;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.AdminSessionService.Hold;
import io.utililabs.jag.admin.session.AdminSessionService.Proof;
import io.utililabs.jag.admin.session.SessionDevice;
import io.utililabs.jag.admin.session.AdminSessionService.Subject;
import io.utililabs.jag.admin.session.AdminSessionService.Ticket;
import io.utililabs.jag.admin.session.SessionCredential;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 로그인 전과 제한 인증 단계를 처리한다. 비밀번호 → 추가 인증 → 최초·만료 비밀번호 변경 순서이며 모두 끝나야 관리 권한이 생긴다.
 * 비용이 큰 비밀번호 계산은 DB 연결을 잡기 전에 끝낸다. 실패는 별도 트랜잭션으로 확정한 뒤 이유를 구별하지 않고 거절한다.
 */
public final class AdminAuthenticationService {
    private static final int MAX_LOGIN = 64;
    private final JdbcAdminAccountRepository accounts;
    private final AdminSessionService sessions;
    private final AdminMfaService mfa;
    private final AdminPasswordEncoder passwords;
    private final AdminLoginFailures failures;
    private final AdminAccessQuery access;
    private final SessionViewQuery views;
    private final AdministrationAudit audit;
    private final TransactionTemplate transaction;
    private final String environment;
    private final String decoy;

    AdminAuthenticationService(JdbcAdminAccountRepository accounts, AdminSessionService sessions, AdminMfaService mfa,
                               AdminPasswordEncoder passwords, AdminLoginFailures failures, AdminAccessQuery access,
                               SessionViewQuery views, AdministrationAudit audit, TransactionTemplate transaction,
                               String environment) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.mfa = mfa;
        this.passwords = passwords;
        this.failures = failures;
        this.access = access;
        this.views = views;
        this.audit = audit;
        this.transaction = transaction;
        this.environment = environment;
        this.decoy = passwords.encode(MfaProtection.newToken().toCharArray());
    }

    /**
     * 아이디와 비밀번호를 확인하고 서버 정책과 계정 상태에 맞는 다음 인증 단계를 발급한다.
     *
     * @param csrf 새 세션에 묶을 CSRF 원문
     * @param trace 감사와 오류 안내를 잇는 추적 값
     */
    public Progress login(String login, char[] password, String csrf, String trace, SessionDevice device) {
        // 저장할 수 없는 길이의 ID는 조회하지 않고 없는 계정과 같게 처리한다.
        var account = login == null || login.length() > MAX_LOGIN ? Optional.<LoginAccount>empty()
                : accounts.findLogin(login);
        // 없는 계정도 같은 비용으로 계산해 응답 시간으로 계정 존재를 알 수 없게 한다.
        String hash = account.map(value -> value.hash()).orElse(decoy);
        boolean matched = AdminPasswordEncoder.comparable(password) && passwords.matches(password, hash);
        if (account.isEmpty()) {
            failures.unknown();
            throw rejected();
        }
        var user = account.get();
        var progress = user.hash() != null && matched && user.available() ? transaction.execute(_ -> begin(user, login, csrf, trace, device))
                : Optional.<Progress>empty();
        return java.util.Objects.requireNonNull(progress).orElseThrow(() -> {
            failures.record(user.id(), login, AuditAction.LOGIN, matched ? "AUTH.STATE" : "AUTH.PASSWORD", trace);
            return rejected();
        });
    }

    /** 비밀번호를 계산하는 동안 계정이 잠기거나 바뀌었는지 행을 잠가 다시 확인한다. */
    private Optional<Progress> begin(LoginAccount user, String login, String csrf, String trace, SessionDevice device) {
        var current = accounts.lockUnchanged(user);
        if (current.isEmpty() || access.primary(user.id()).isEmpty()) {
            return Optional.empty();
        }
        // 이미 등록한 사용자와 만료된 비밀번호는 선택 설치에서도 이 경로를 쓸 수 없다.
        if (!current.get().enrolled() && !current.get().expired() && sessions.allowsPasswordOnly(user.id())) {
            var authenticated = sessions.issue(user.id(), csrf, Proof.PASSWORD_ONLY, false, device);
            accounts.recordSuccess(user.id());
            record(user.id(), login, AuditAction.LOGIN, "비밀번호 단독 로그인", trace);
            return Optional.<Progress>of(new Progress(Stage.AUTHENTICATED, authenticated, null, List.of(), views.view(user.id(), login)));
        }
        var ticket = sessions.issue(user.id(), csrf, Proof.PENDING, true, device);
        if (current.get().enrolled()) {
            return Optional.<Progress>of(new Progress(Stage.MFA, ticket, null, List.of(), null));
        }
        if (current.get().expired()) {
            return Optional.<Progress>of(new Progress(Stage.CHANGE_PASSWORD, ticket, null, List.of(), null));
        }
        // 등록 중인 자격은 계정마다 한 건이다. 다른 탭의 이전 QR로 새 자격을 열지 못하게 한다.
        sessions.revokeOtherPending(user.id(), ticket.id());
        return Optional.<Progress>of(new Progress(Stage.ENROLL, ticket, mfa.enroll(user.id(), login, ticket.id()), List.of(), null));
    }

    /**
     * 제한 세션에서 인증 코드나 복구 코드를 확인한다. 맞으면 제한 세션을 버리고 새 세션을 발급한다.
     * 등록 중인 계정은 복구 코드를 쓸 수 없고, 등록이 끝나면 새 복구 코드를 한 번만 돌려준다.
     */
    public Progress verify(SessionCredential credential, String csrf, String code, boolean recovery, String trace,
                           SessionDevice device) {
        Object result = transaction.execute(_ -> {
            var subject = sessions.current(credential, Hold.UPDATE);
            if (subject.passwordOnly() || subject.verified() || !subject.enrolled() && (subject.expired() || recovery)) {
                throw SafeFailure.unauthenticated();
            }
            List<String> codes = List.of();
            if (!subject.enrolled()) {
                var issued = mfa.register(subject, code);
                if (issued.isEmpty()) {
                    return subject;
                }
                codes = issued.get();
                sessions.revokeAll(subject.user());
                record(subject.user(), subject.login(), AuditAction.MFA, "추가 인증 최초 등록", trace);
            } else if (!(recovery ? mfa.consumeRecovery(subject.user(), code) : mfa.verifyCode(subject.user(), code))) {
                return subject;
            } else {
                sessions.revoke(subject.session());
            }
            return advance(subject, codes, csrf, recovery, trace, device);
        });
        if (result instanceof Progress progress) {
            return progress;
        }
        var subject = (Subject) java.util.Objects.requireNonNull(result);
        failures.record(subject.user(), subject.login(), AuditAction.LOGIN, "AUTH.CODE", trace);
        throw SafeFailure.rejected("AUTH.CODE", "코드가 일치하지 않습니다. 새 코드를 확인해 다시 입력하세요.");
    }

    private Progress advance(Subject subject, List<String> codes, String csrf, boolean recovery, String trace,
                             SessionDevice device) {
        var ticket = sessions.issue(subject.user(), csrf, Proof.MFA, subject.expired(), device);
        if (subject.expired()) {
            return new Progress(Stage.CHANGE_PASSWORD, ticket, null, List.of(), null);
        }
        accounts.recordSuccess(subject.user());
        record(subject.user(), subject.login(), AuditAction.LOGIN, recovery ? "복구 코드로 로그인" : "로그인", trace);
        return new Progress(codes.isEmpty() ? Stage.AUTHENTICATED : Stage.RECOVERY_CODES, ticket, null, codes,
                views.view(subject.user(), subject.login()));
    }

    /**
     * 최초 또는 만료된 비밀번호를 바꾼다. 추가 인증을 등록한 계정은 그 확인을 마친 제한 세션에서만 바꿀 수 있다.
     * 성공하면 모든 세션이 끝나고 새 비밀번호로 다시 로그인한다.
     */
    public void changePassword(Subject subject, SessionCredential credential, char[] current, char[] next,
                               char[] confirmation, String trace) {
        if (!subject.expired() || subject.enrolled() != subject.verified()) {
            throw SafeFailure.unauthenticated();
        }
        String encoded = prepare(subject.login(), current, next, confirmation);
        String stored = accounts.passwordHash(subject.user());
        if (!passwords.matches(current, stored)) {
            failures.record(subject.user(), subject.login(), AuditAction.PASSWORD, "AUTH.PASSWORD", trace);
            throw SafeFailure.invalid("current", "현재 비밀번호를 확인하세요.");
        }
        transaction.executeWithoutResult(_ -> {
            if (!subject.equals(sessions.current(credential, Hold.UPDATE))) {
                throw SafeFailure.unauthenticated();
            }
            // 확인한 뒤 다른 요청이 먼저 바꿨으면 지금 확인한 비밀번호는 더 이상 근거가 아니다.
            if (!stored.equals(accounts.passwordHash(subject.user()))) {
                throw SafeFailure.conflict();
            }
            replacePassword(subject.user(), subject.login(), encoded, "비밀번호 변경", trace);
        });
    }

    /** 현재 세션만 끝낸다. 추가 인증 단계에서 취소한 제한 세션도 폐기하며, 로그인을 마친 세션일 때만 이력에 남긴다. */
    public void logout(Subject subject, String trace) {
        transaction.executeWithoutResult(_ -> {
            sessions.revoke(subject.session());
            if (subject.complete()) {
                record(subject.user(), subject.login(), AuditAction.LOGOUT, "로그아웃", trace);
            }
        });
    }

    /** 새 비밀번호의 규칙과 확인 값을 칸별로 검사하고 저장할 검증값을 만든다. DB 연결을 잡기 전에 호출한다. */
    String prepare(String login, char[] current, char[] next, char[] confirmation) {
        String violation = AdminPasswordEncoder.violation(login, next);
        if (violation != null) {
            throw SafeFailure.invalid("next", violation);
        }
        if (!Arrays.equals(next, confirmation)) {
            throw SafeFailure.invalid("confirmation", "새 비밀번호와 확인이 일치하지 않습니다.");
        }
        if (current != null && Arrays.equals(current, next)) {
            throw SafeFailure.invalid("next", "현재 비밀번호와 다른 비밀번호를 입력하세요.");
        }
        return passwords.encode(next);
    }

    /** 일회용 설정 링크로 첫 비밀번호를 정한다. 링크가 만료·사용·폐기되었는지는 구별해 알리지 않는다. */
    public void setup(String token, char[] next, char[] confirmation, String trace) {
        // 모르는 링크로 비싼 계산을 반복시키지 못하게 먼저 확인한다. 실제 소비는 아래 트랜잭션에서 한 번만 이루어진다.
        UUID user = sessions.pendingSetup(token).orElseThrow(AdminAuthenticationService::invalidLink);
        String login = accounts.login(user);
        String encoded = prepare(login, null, next, confirmation);
        transaction.executeWithoutResult(_ -> {
            if (sessions.consumeSetup(token).filter(user::equals).isEmpty()) {
                throw invalidLink();
            }
            replacePassword(user, login, encoded, "설정 링크로 비밀번호 설정", trace);
        });
    }

    /** 호출자의 트랜잭션에서 비밀번호를 바꾸고 모든 세션을 끝낸다. 계정 행을 이미 잠근 상태여야 한다. */
    void replacePassword(UUID user, String login, String encoded, String summary, String trace) {
        accounts.changePassword(user, encoded);
        sessions.revokeAll(user);
        record(user, login, AuditAction.PASSWORD, summary, trace);
    }

    private void record(UUID user, String login, AuditAction action, String summary, String trace) {
        audit.record(environment, user, trace, AuditEntry.of(action, "admin-accounts", user, login).summary(summary));
    }

    private static SafeFailure rejected() {
        return new SafeFailure(SafeFailure.Kind.UNAUTHENTICATED, "AUTH.REJECTED",
                "로그인할 수 없습니다. 입력한 정보를 확인하거나 시스템 관리자에게 문의하세요.", List.of());
    }

    private static SafeFailure invalidLink() {
        return SafeFailure.rejected("AUTH.LINK", "사용할 수 없는 링크입니다. 시스템 관리자에게 비밀번호 초기화를 다시 요청하세요.");
    }

    /** 화면이 다음에 열 단계다. */
    public enum Stage {
        /** 인증 코드 또는 복구 코드 입력. */
        MFA,
        /** 추가 인증 최초 등록. */
        ENROLL,
        /** 최초·만료 비밀번호 변경. */
        CHANGE_PASSWORD,
        /** 등록을 마치고 복구 코드를 한 번 표시. */
        RECOVERY_CODES,
        /** 로그인 완료. */
        AUTHENTICATED
    }

    /**
     * 한 단계를 마친 결과다. 쿠키 원문은 HTTP 경계에서만 쓰고 본문에 넣지 않는다.
     *
     * @param uri 등록용 QR 주소. 등록 단계에서만 있다
     * @param recoveryCodes 등록을 마쳤을 때 한 번만 보이는 복구 코드
     * @param session 로그인이 끝났을 때의 표시 정보
     */
    public record Progress(Stage stage, Ticket ticket, String uri, List<String> recoveryCodes, SessionView session) {
        /** 등록 주소와 복구 코드를 진단 출력에 남기지 않는다. */
        @Override
        public String toString() {
            return "Progress[" + stage + "]";
        }
    }
}
