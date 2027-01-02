package io.utililabs.jag.admin.guard;

import org.jspecify.annotations.NonNull;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;

import io.utililabs.jag.admin.identity.AdminReauthentication;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.AdminSessionService.Hold;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectActions;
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
    private final AdminHistoryLimit downloads = new AdminHistoryLimit(1, 2);
    private final AdminHistoryLimit limit = new AdminHistoryLimit();
    private final TransactionTemplate reading;
    private final TransactionTemplate history;
    private final TransactionTemplate writing;
    private final String environment;
    private final io.utililabs.jag.configuration.ActiveConfiguration active;

    private <T> T withPaging(java.util.function.Supplier<T> query) {
        var book = active.current().previous(io.utililabs.jag.configuration.CodeBook.class);
        var value = book.map(codes -> codes.name("LIST_PAGE_DEFAULT","DEFAULT")).orElse("");
        if (!value.matches("[1-9][0-9]{0,2}")) return query.get();
        return io.utililabs.jag.shared.ListQuery.withPageSize(Integer.parseInt(value),query);
    }

    AdminRequestGuard(JdbcClient db, @NonNull PlatformTransactionManager transactions, AdminSessionService sessions,
                      AdminAccessQuery access, AdminReauthentication reauthentication, AdminChangeLedger ledger,
                      String environment, io.utililabs.jag.configuration.ActiveConfiguration active) {
        this.active = active;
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
    private static TransactionTemplate readOnly(@NonNull PlatformTransactionManager transactions, int seconds) {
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

    /** 조회를 마친 직후 유효기간 만료 등으로 범위가 달라지면 이전 결과를 보내지 않는다. */
    @Override
    public <T> T readObjects(String permission, Function<ObjectActions, T> query) {
        return scopedRead(permission, actor -> ObjectActions.of(actor, menu(permission)), query);
    }

    /** 수정 양식에 권한 밖의 행이 섞이면 호출자는 해당 행을 읽기 전용으로 내려야 한다. */
    @Override
    public <T> T download(String menu, boolean editable, boolean sensitive, Function<ObjectActions, T> query) {
        var request = AdminRequest.current();
        return downloads.run(request.authentication().subject().user(), () -> scopedRead(menu + ":export",
                actor -> ObjectActions.download(actor, menu, editable, sensitive), query));
    }

    /** 편집 양식과 일반 보고서가 같은 사용자별 동시 작업 한도를 공유한다. */
    @Override
    public <T> T report(String menu, Function<ManagementActor,T> query) {
        var request = AdminRequest.current();
        return downloads.run(request.authentication().subject().user(), () -> readScoped(menu + ":export", query));
    }

    /** 원본 자료 없이 빈 양식만 만드는 경로다. 기존 설정과 보고서는 별도 내려받기 권한을 요구한다. */
    @Override
    public <T> T registrationForm(String menu,Function<ManagementActor,T> query) {
        var request=AdminRequest.current();
        return downloads.run(request.authentication().subject().user(),()->readScoped(menu+":edit",actor->{
            actor.requireObject(menu+":edit",null);
            return query.apply(actor);
        }));
    }

    /** 다른 메뉴의 대상 범위와 사용자까지 결과에 영향을 주는 승인 조회를 보호한다. */
    @Override
    public <T> T readScoped(String permission, Function<ManagementActor, T> query) {
        return scopedRead(permission, Function.identity(), query);
    }

    private <S,T> T scopedRead(String permission, Function<ManagementActor, S> evaluate,
                               Function<S, T> query) {
        return scopedRead(permission,evaluate,query,reading);
    }

    private <S,T> T scopedRead(String permission,Function<ManagementActor,S> evaluate,
                               Function<S,T> query,TransactionTemplate transaction) {
        var request = AdminRequest.current();
        record ScopedResult<A,V>(A scope, V value) {}
        var result = transaction.execute(_ -> {
            var scope = evaluate.apply(objectActor(request, Hold.NONE, permission, request.trace()));
            return new ScopedResult<>(scope, withPaging(() -> query.apply(scope)));
        });
        reading.executeWithoutResult(_ -> {
            var current = evaluate.apply(objectActor(request, Hold.NONE, permission, request.trace()));
            if (result == null || current == null || !Objects.equals(result.scope(), current)) throw SafeFailure.forbidden();
        });
        return java.util.Objects.requireNonNull(result).value();
    }

    /** 개별 허용을 일반 변경이나 위임에 사용하지 않도록 전용 경계로 구분한다. */
    @Override
    public <T> T changeObject(String permission, Function<ManagementActor, T> command) {
        return execute(AdminRequest.current(), permission, command, true);
    }

    @Override
    public <T> T signedIn(Function<ManagementActor, T> query) {
        return read(null, query);
    }

    @Override
    public <T> T history(String permission, Function<ManagementActor, T> query) {
        var request = AdminRequest.current();
        return limit.run(request.authentication().subject().user(), () -> guardedRead(request, permission, history, actor -> {
            limitHistory();
            return query.apply(actor);
        }));
    }

    /** 이력 자체는 전체 권한을 요구한다. 인스턴스별 허용은 현재 상태로 가는 링크에만 쓴다. */
    @Override
    public <T> T scopedHistory(String permission,Function<ManagementActor,T> query) {
        var request=AdminRequest.current();
        return limit.run(request.authentication().subject().user(),()->scopedRead(permission,actor->{
            actor.require(permission);
            actor.require(menu(permission)+":"+VIEW);
            return actor;
        },actor->{
            limitHistory();
            return query.apply(actor);
        },history));
    }

    private void limitHistory() {
        // 연결이 끊겨 취소 신호가 닿지 않아도 DB가 스스로 멈추게 한다.
        db.sql("SELECT set_config('statement_timeout', '5000', true)").query(String.class).single();
    }

    /** 일관된 목록을 만드는 도중에도 로그아웃이나 권한 회수가 가능하다. 이전 스냅샷을 벗어나 응답 직전에 확인한다. */
    private <T> T guardedRead(AdminRequest request, String permission, TransactionTemplate transaction,
                              Function<ManagementActor, T> query) {
        var result = transaction.execute(_ -> new Completed<>(withPaging(
                () -> query.apply(actor(request, Hold.NONE, permission, request.trace())))));
        reading.executeWithoutResult(_ -> actor(request, Hold.NONE, permission, request.trace()));
        return Objects.requireNonNull(result).value();
    }

    // 명령이 정상적으로 반환한 null과 트랜잭션 자체의 반환값 부재를 구분한다.
    private record Completed<T>(T value) {}

    @Override
    public <T> T change(String permission, Function<ManagementActor, T> command) {
        return execute(AdminRequest.current(), permission, command, false);
    }

    @Override
    public <T> T confirmed(String permission, char[] password, Function<ManagementActor, T> command) {
        return reauthenticate(permission,password,command,false);
    }

    @Override
    public <T> T confirmedObject(String permission, char[] password, Function<ManagementActor, T> command) {
        return reauthenticate(permission,password,command,true);
    }

    private <T> T reauthenticate(String permission,char[] password,Function<ManagementActor,T> command,boolean scoped) {
        var request = AdminRequest.current();
        try {
            // 권한이 없는 요청은 비밀번호 비교와 실패 횟수 기록까지 가지 않게 먼저 거절한다.
            try {
                reading.executeWithoutResult(_ -> {
                    if (scoped) objectActor(request,Hold.NONE,permission,request.trace());
                    else actor(request,Hold.NONE,permission,request.trace());
                });
            } catch (SafeFailure refusal) {
                // 실제 변경 트랜잭션에 도달하지 않은 권한 거절도 감사 대상이다.
                if (refusal.kind() == SafeFailure.Kind.FORBIDDEN) ledger.rejected(request, permission, refusal);
                throw refusal;
            }
            var subject = request.authentication().subject();
            reauthentication.confirm(subject.user(), subject.login(), password, request.trace());
        } finally {
            // 사전 인가에서 실패하면 재인증기에 도달하지 않는다.
            if (password != null) java.util.Arrays.fill(password, '\0');
        }
        return execute(request, permission, command, scoped);
    }

    private <T> T execute(AdminRequest request, String permission, Function<ManagementActor, T> command, boolean scoped) {
        try {
            return Objects.requireNonNull(writing.execute(_ -> {
                serialize(permission);
                String key = request.idempotencyKey();
                // 본인 계정 변경은 자기 행을 바꾸므로 처음부터 쓰기 잠금을 잡아 잠금 승격 교착을 막는다.
                String correlation = key == null ? request.trace() : key;
                var actor = scoped ? objectActor(request, Hold.SHARE, permission, correlation)
                        : actor(request, permission == null ? Hold.UPDATE : Hold.SHARE, permission, correlation);
                if (key != null) {
                    ledger.claim(actor.userId(), key);
                }
                return new Completed<>(command.apply(actor));
            })).value();
        } catch (SafeFailure refusal) {
            switch (refusal.kind()) {
                case FORBIDDEN, INVALID, CONFLICT, REJECTED, MISSING -> ledger.rejected(request, permission, refusal);
                default -> { }
            }
            throw refusal;
        }
    }

    /** 요청자 행보다 먼저 잡아야 두 관리자가 서로를 바꿀 때 교착이 생기지 않는다. */
    private void serialize(String permission) {
        if (permission != null && SERIALIZED.contains(menu(permission))) {
            db.sql("SELECT pg_advisory_xact_lock(hashtextextended('jag.admin.authority', 0))")
                    .query((_, _) -> true).single();
        }
    }

    private ManagementActor objectActor(AdminRequest request, Hold hold, String permission, String correlation) {
        var authenticated = actor(request, hold, null, correlation);
        var actor = new ManagementActor(authenticated.userId(), authenticated.login(), authenticated.sessionId(),
                environment, authenticated.permissions(), correlation, access.objectScopes(authenticated.userId()));
        if (!actor.scope(permission).present() || !actor.scope(menu(permission) + ":" + VIEW).present()) {
            throw SafeFailure.forbidden();
        }
        return actor;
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
