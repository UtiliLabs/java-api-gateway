package io.utililabs.jag.admin.identity;

import io.utililabs.jag.admin.identity.infrastructure.JdbcAdminAccountRepository;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection.Field;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** 로그인 완료와 새로고침 복원이 같은 세션 표시 정보를 쓰게 한다. */
public final class SessionViewQuery {
    private final JdbcAdminAccountRepository accounts;
    private final PersonalDataProtection personal;
    private final AdminAccessQuery access;
    private final String environment;
    private final List<String> modules;

    SessionViewQuery(JdbcAdminAccountRepository accounts, PersonalDataProtection personal, AdminAccessQuery access,
                     String environment, Set<String> modules) {
        this.accounts = accounts;
        this.personal = personal;
        this.access = access;
        this.environment = environment;
        this.modules = modules.stream().sorted().toList();
    }

    /** 유효한 권한 그룹이 없으면 세션을 쓸 수 없는 것과 같으므로 거절한다. */
    public SessionView view(UUID user, String login) {
        var group = access.primary(user).orElseThrow(SafeFailure::unauthenticated);
        String name = personal.open(Field.NAME, user, accounts.protectedName(user));
        return new SessionView(login, PersonalMask.name(name), group.code(), group.name(), environment,
                access.usable(user).stream().sorted().toList(), modules);
    }
}
