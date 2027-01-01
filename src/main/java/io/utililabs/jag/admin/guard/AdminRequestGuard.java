package io.utililabs.jag.admin.guard;

import java.util.Set;
import java.util.function.Function;

import io.utililabs.jag.admin.identity.AdminReauthentication;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.AdminSessionService.Hold;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 관리 API의 공통 실행 경계를 DB 권위로 구현한다. 필터가 확인한 세션을 믿지 않고 업무와 같은 트랜잭션에서
 * 세션·보안 세대·권한을 다시 읽는다. 변경 중에는 요청자 계정 행을 잡아 권한 회수와 엇갈리지 않게 한다.
 */
final class AdminRequestGuard implements ManagementGuard {
    /** 관리자끼리 서로의 계정·그룹을 바꾸는 메뉴다. 한 번에 하나씩 처리해 교착과 마지막 관리자 판정의 경합을 없앤다. */
    private static final Set<String> SERIALIZED = Set.of("admin-accounts", "role-groups", "menu-management");
    private static final String VIEW = "view";
    private final JdbcClient db;
    private final AdminSessionService sessions;
    private final AdminAccessQuery access;
    private final AdminReauthentication reauthentication;
    private final AdminChangeLedger ledger;
    private final AdminHistoryLimit limit = new AdminHistoryLimit();
    private final TransactionTemplate reading;
    private final TransactionTemplate history;
    private final TransactionTemplate writing;
    private final String environment;

    AdminRequestGuard(JdbcClient db, PlatformTransactionManager transactions, AdminSessionService sessions,
                      AdminAccessQuery access, AdminReauthentication reauthentication, AdminChangeLedger ledger,
                      String environment) {
        this.db = db;
        this.sessions = sessions;
        this.access = access;
        this.reauthentication = reauthentication;
        this.ledger = ledger;
        this.environment = environment;
        reading = readOnly(transactions, 10);
        history = readOnly(transactions, 5);
        writing = new TransactionTemplate(transactions);
        writing.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        writing.setTimeout(15);
    }

    /** 전체 건수와 현재 페이지가 같은 시점의 자료가 되게 한다. */
    private static TransactionTemplate readOnly(PlatformTransactionManager transactions, int seconds) {
        var template = new TransactionTemplate(transactions);
        template.setReadOnly(true);
        template.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        template.setTimeout(seconds);
        return template;
    }

    @Override
    public <T> T read(String permission, Function<ManagementActor, T> query) {
        var request = AdminRequest.current();
        return guardedRead(request, permission, reading, query);
    }

    @Override
    public <T> T signedIn(Function<ManagementActor, T> query) {
        return read(null, query);
    }

    @Override
    public <T> T history(String permission, Function<ManagementActor, T> query) {
        var request = AdminRequest.current();
        return limit.run(request.authentication().subject().user(), () -> guardedRead(request, permission, history, actor -> {
            // 연결이 끊겨 취소 신호가 닿지 않아도 DB가 스스로 멈추게 한다.
            db.sql("SELECT set_config('statement_timeout', '5000', true)").query(String.class).single();
            return query.apply(actor);
        }));
    }

    /** 일관된 목록을 만드는 도중에도 로그아웃이나 권한 회수가 가능하다. 이전 스냅샷을 벗어나 응답 직전에 확인한다. */
    private <T> T guardedRead(AdminRequest request, String permission, TransactionTemplate transaction,
                              Function<ManagementActor, T> query) {
        var result = transaction.execute(status -> query.apply(actor(request, Hold.NONE, permission, request.trace())));
        reading.executeWithoutResult(status -> actor(request, Hold.NONE, permission, request.trace()));
        return result;
    }

    @Override
    public <T> T change(String permission, Function<ManagementActor, T> command) {
        return execute(AdminRequest.current(), permission, command);
    }

    @Override
    public <T> T confirmed(String permission, char[] password, Function<ManagementActor, T> command) {
        var request = AdminRequest.current();
        try {
            // 권한이 없는 요청은 비밀번호 비교와 실패 횟수 기록까지 가지 않게 먼저 거절한다.
            reading.executeWithoutResult(status -> actor(request, Hold.NONE, permission, request.trace()));
            var subject = request.authentication().subject();
            reauthentication.confirm(subject.user(), subject.login(), password, request.trace());
        } finally {
            // 사전 인가에서 실패하면 재인증기에 도달하지 않는다.
            if (password != null) java.util.Arrays.fill(password, '\0');
        }
        return execute(request, permission, command);
    }

    private <T> T execute(AdminRequest request, String permission, Function<ManagementActor, T> command) {
        try {
            return writing.execute(status -> {
                serialize(permission);
                String key = request.idempotencyKey();
                // 본인 계정 변경은 자기 행을 바꾸므로 처음부터 쓰기 잠금을 잡아 잠금 승격 교착을 막는다.
                var actor = actor(request, permission == null ? Hold.UPDATE : Hold.SHARE, permission,
                        key == null ? request.trace() : key);
                if (key != null) {
                    ledger.claim(actor.userId(), key);
                }
                return command.apply(actor);
            });
        } catch (SafeFailure refusal) {
            switch (refusal.kind()) {
                case FORBIDDEN, CONFLICT, REJECTED -> ledger.rejected(request, permission, refusal);
                default -> { }
            }
            throw refusal;
        }
    }

    /** 요청자 행보다 먼저 잡아야 두 관리자가 서로를 바꿀 때 교착이 생기지 않는다. */
    private void serialize(String permission) {
        if (permission != null && SERIALIZED.contains(menu(permission))) {
            db.sql("SELECT pg_advisory_xact_lock(hashtextextended('jag.admin.authority', 0))")
                    .query((r, n) -> true).single();
        }
    }

    private ManagementActor actor(AdminRequest request, Hold hold, String permission, String correlation) {
        var subject = sessions.current(request.authentication().credential(), hold);
        if (!subject.complete()) {
            throw SafeFailure.unauthenticated();
        }
        var actor = new ManagementActor(subject.user(), subject.login(), subject.session(), environment,
                access.usable(subject.user()), correlation);
        if (permission != null) {
            actor.require(permission);
            // 조회 권한이 회수된 메뉴는 다른 행위 권한이 남아 있어도 쓸 수 없다.
            actor.require(menu(permission) + ":" + VIEW);
        }
        return actor;
    }

    private static String menu(String permission) {
        return permission.substring(0, permission.indexOf(':'));
    }
}
