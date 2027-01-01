package io.utililabs.jag.admin.identity;

import io.utililabs.jag.admin.identity.infrastructure.JdbcAdminAccountRepository;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.audit.AuditOutcome;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 본인 확인 실패를 계정의 실패 횟수와 감사에 함께 확정한다. 거절된 업무 트랜잭션과 분리해 되돌려지지 않게 한다.
 * 밖으로 나가는 안내는 호출자가 정하며 계정이 있는지, 잠겼는지를 구별하지 않는다.
 */
public final class AdminLoginFailures {
    private static final Logger LOG = LoggerFactory.getLogger(AdminLoginFailures.class);
    private static final long REPORT_INTERVAL = Duration.ofMinutes(1).toNanos();
    private final JdbcAdminAccountRepository accounts;
    private final AdministrationAudit audit;
    private final TransactionTemplate transaction;
    private final String environment;
    private final AtomicLong unknown = new AtomicLong();
    private final AtomicLong reported = new AtomicLong(System.nanoTime() - REPORT_INTERVAL);

    AdminLoginFailures(JdbcAdminAccountRepository accounts, AdministrationAudit audit, TransactionTemplate transaction,
                       String environment) {
        this.accounts = accounts;
        this.audit = audit;
        this.transaction = transaction;
        this.environment = environment;
    }

    /** 등록된 계정의 실패를 남긴다. 이미 잠긴 계정은 기록하지 않아 반복 시도로 이력이 불어나지 않는다. */
    void record(UUID user, String login, AuditAction action, String code, String trace) {
        transaction.executeWithoutResult(status -> {
            if (accounts.recordFailure(user)) {
                audit.record(environment, null, trace,
                        AuditEntry.of(action, "admin-accounts", user, login).failed(AuditOutcome.FAIL, code));
            }
        });
    }

    /** 등록되지 않은 계정은 입력값을 남기지 않는다. 비밀번호를 ID 칸에 잘못 입력한 경우가 섞이기 때문이다. */
    void unknown() {
        long total = unknown.incrementAndGet();
        long last = reported.get();
        long now = System.nanoTime();
        if (now - last >= REPORT_INTERVAL && reported.compareAndSet(last, now)) {
            LOG.warn("등록되지 않은 계정의 로그인 시도가 있습니다. 기동 이후 누적 {}건", total);
        }
    }
}
