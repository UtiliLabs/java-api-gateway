package io.utililabs.jag.admin.identity;

import io.utililabs.jag.admin.identity.infrastructure.JdbcAdminAccountRepository;
import io.utililabs.jag.admin.identity.password.AdminPasswordEncoder;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Arrays;
import java.util.UUID;

/**
 * 중요한 변경 직전에 로그인한 본인의 현재 비밀번호를 다시 확인한다. 비용이 큰 비교는 트랜잭션을 열기 전에 끝낸다.
 * 확인과 실행 사이에 비밀번호가 바뀌면 보안 세대가 달라져 실행 트랜잭션의 세션 재확인에서 거절된다.
 */
public final class AdminReauthentication {
    private final JdbcAdminAccountRepository accounts;
    private final AdminPasswordEncoder passwords;
    private final AdminLoginFailures failures;

    AdminReauthentication(JdbcAdminAccountRepository accounts, AdminPasswordEncoder passwords, AdminLoginFailures failures) {
        this.accounts = accounts;
        this.passwords = passwords;
        this.failures = failures;
    }

    /** 일치하면 그대로 돌아온다. 틀리면 실패 횟수와 감사를 확정한 뒤 거절한다. 입력 배열은 항상 지운다. */
    public void confirm(UUID user, String login, char[] password, String trace) {
        try {
            if (!AdminPasswordEncoder.comparable(password)) {
                throw SafeFailure.invalid("password", "현재 비밀번호를 입력하세요.");
            }
            if (!passwords.matches(password, accounts.passwordHash(user))) {
                failures.record(user, login, AuditAction.PASSWORD, "AUTH.REAUTH", trace);
                throw SafeFailure.rejected("AUTH.REAUTH", "본인 확인 비밀번호가 일치하지 않습니다.");
            }
        } finally {
            if (password != null) {
                Arrays.fill(password, '\0');
            }
        }
    }
}
