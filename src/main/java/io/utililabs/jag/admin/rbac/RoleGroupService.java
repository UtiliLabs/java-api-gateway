package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.shared.JdbcRows;
import org.jspecify.annotations.NonNull;
import java.sql.Types;
import java.util.Collection;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 권한 그룹을 등록·수정하고 메뉴·버튼 권한을 저장한다. 요청자가 갖지 않은 권한은 줄 수 없고, 더 넓은 그룹은 고칠 수 없다.
 * 권한이 바뀌면 그 그룹을 쓰는 계정의 세션을 끝내 모든 인스턴스가 다음 요청부터 새 권한으로 판정한다.
 */
public final class RoleGroupService {
    private static final String MENU = "role-groups";
    private static final String EDIT = "role-groups:edit";
    private static final String GRANT = "role-groups:grant";
    private static final String STATUS = "role-groups:status";
    private static final String DELETE = "role-groups:delete";
    private static final Pattern CODE = Pattern.compile("[A-Z][A-Z0-9_]{1,15}");
    private static final int MAX_KEYS = 2_000;
    private final RoleObjectScope scopes;
    private final GroupApprovalPolicies policies;
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final AdminAccessQuery access;
    private final AdminSessionService sessions;
    private final AdministrationAudit audit;
    private final String environment;

    RoleGroupService(ManagementGuard guard, JdbcClient db, AdminAccessQuery access, AdminSessionService sessions,
                     AdministrationAudit audit, String environment) {
        this.scopes = new RoleObjectScope(db);
        this.policies = new GroupApprovalPolicies(db);
        this.guard = guard;
        this.db = db;
        this.access = access;
        this.sessions = sessions;
        this.audit = audit;
        this.environment = environment;
    }

    /** 그룹을 등록한다. 미부여 상태로 시작하며, 복사 원본을 고르면 요청자가 줄 수 있는 권한만 가져온다. */
    public String create(Map<String, Object> body) {
        return guard.change(EDIT, actor -> {
            var input = InputDocument.of(body);
            String code = input.matching("id", CODE, 16, "영문 대문자로 시작하고 대문자·숫자·_ 로 2~16자 입력하세요.");
            String name = input.text("name", 80);
            String description = input.optionalNote("description", 2000);
            boolean enabled = input.flag("enabled", true);
            String source = input.optionalMatching("copyFrom", CODE, 16, "복사할 그룹을 다시 선택하세요.");
            long expected = source == null ? 0 : input.number("copyRevision", 1, Long.MAX_VALUE);
            if (input.valid() && exists(code)) {
                input.reject("id", "이미 사용 중이거나 삭제된 그룹 ID입니다.");
            }
            input.finish();
            var grants = new Grants(Set.of(), Set.of());
            UUID originalId = null;
            if (source != null) {
                // 복사 화면을 연 뒤 원본의 허용·거부가 바뀐 경우 다시 검토하게 한다.
                actor.require(GRANT);
                if (RoleGroupQuery.ADMINISTRATORS.equals(source)) {
                    throw SafeFailure.rejected("ROLE.COPY_LOCKED", "시스템 관리자 그룹은 복사할 수 없습니다.");
                }
                var original = lock(source);
                RowRevision.require(original.revision(), expected);
                originalId = original.id();
                grants = copied(read(originalId), access.granted(actor.userId()));
            }
            UUID id = UUID.randomUUID();
            db.sql("""
                    INSERT INTO admin_role (role_id, role_code, environment, name, description, enabled, state, created_by)
                    VALUES (:id, :code, :env, :name, :description, :enabled, 'ACTIVE', :actor)
                    """).param("id", id).param("code", code).param("env", environment).param("name", name)
                    .param("description", description, Types.VARCHAR).param("enabled", enabled)
                    .param("actor", actor.userId()).update();
            store(id, grants);
            int policyCount = 0;
            if (originalId != null) {
                scopes.copy(actor, originalId, id);
                // 승인 필수나 즉시 승인 금지가 설치 기본값으로 되돌아가지 않게 한다.
                policyCount = policies.copy(actor, originalId, id);
            }
            audit.record(actor, AuditEntry.of(AuditAction.SAVE, MENU, id, code)
                    .summary(source == null ? "권한 그룹 등록" : "권한 그룹 복사 등록 (원본 " + source + ", 결재 설정 " + policyCount + "건)")
                    .change("name", null, name).change("description", null, description).change("enabled", null, enabled)
                    .change("allow", null, joined(grants.keys())).change("deny", null, joined(grants.denies())));
            return code;
        });
    }

    /** 삭제한 그룹의 ID도 작업 이력에서 가리키므로 다시 쓰지 않는다. */
    private boolean exists(String code) {
        return db.sql("SELECT EXISTS (SELECT 1 FROM admin_role WHERE environment = :env AND role_code = :code)")
                .param("env", environment).param("code", code).query(Boolean.class).single();
    }

    /** 거부는 모두 가져와 복사본이 원본보다 느슨해지지 않게 한다. 조회 권한을 줄 수 없는 메뉴는 통째로 뺀다. */
    private static @NonNull Grants copied(Grants source, Set<String> mine) {
        var allowed = source.keys().stream().filter(mine::contains)
                .filter(key -> mine.contains(view(key)) && source.keys().contains(view(key))).collect(Collectors.toSet());
        allowed.removeAll(source.denies());
        return new Grants(allowed, source.denies());
    }

    /** 이름·설명·사용 여부를 고친다. 권한은 바꾸지 않는다. */
    public void edit(String code, long revision, Map<String, Object> body) {
        guard.change(EDIT, actor -> {
            var stored = open(actor, code, revision);
            var input = InputDocument.of(body);
            String name = input.text("name", 80);
            String description = input.optionalNote("description", 2000);
            boolean enabled = input.flag("enabled", stored.enabled());
            input.finish();
            if (enabled != stored.enabled()) {
                actor.require(STATUS);
                requireUnused(stored, enabled);
            }
            db.sql("UPDATE admin_role SET name = :name, description = :description, enabled = :enabled, updated_by = :actor, "
                            + "updated_at = " + RowRevision.TOUCHED + " WHERE role_id = :id")
                    .param("name", name).param("description", description, Types.VARCHAR).param("enabled", enabled)
                    .param("actor", actor.userId()).param("id", stored.id()).update();
            if (enabled != stored.enabled()) {
                sessions.revokeMembers(stored.id());
            }
            audit.record(actor, AuditEntry.of(AuditAction.SAVE, MENU, stored.id(), code).summary("권한 그룹 수정")
                    .change("name", stored.name(), name).change("description", stored.description(), description)
                    .change("enabled", stored.enabled(), enabled));
            return code;
        });
    }

    /** 메뉴·버튼 권한을 통째로 바꾼다. 같은 권한을 한 그룹이라도 거부하면 다른 그룹의 허용보다 우선한다. */
    public void changeGrants(String code, long revision, Map<String, Object> body) {
        guard.change(GRANT, actor -> {
            var stored = open(actor, code, revision);
            var input = InputDocument.of(body);
            var next = new Grants(Set.copyOf(input.texts("keys", MAX_KEYS, 128)),
                    Set.copyOf(input.texts("denies", MAX_KEYS, 128)));
            String reason = input.text("reason", 500);
            if (input.valid() && reason.length() < 2) {
                input.reject("reason", "변경 사유를 입력하세요.");
            }
            check(next, input);
            input.finish();
            var current = read(stored.id());
            if (next.equals(current)) {
                throw SafeFailure.rejected("ROLE.UNCHANGED", "바뀐 권한이 없습니다.");
            }
            var mine = access.granted(actor.userId());
            if (!mine.containsAll(next.keys())) {
                throw SafeFailure.forbidden("ROLE.GRANT_BEYOND", "내게 없는 권한은 다른 그룹에 줄 수 없습니다.");
            }
            if (!mine.containsAll(minus(current.denies(), next.denies()))) {
                // 거부를 푸는 것도 권한을 주는 일이다. 다른 그룹의 허용이 살아날 수 있다.
                throw SafeFailure.forbidden("ROLE.DENY_BEYOND", "내게 없는 권한의 거부는 풀 수 없습니다.");
            }
            store(stored.id(), next);
            db.sql("UPDATE admin_role SET updated_by = :actor, updated_at = " + RowRevision.TOUCHED + " WHERE role_id = :id")
                    .param("actor", actor.userId()).param("id", stored.id()).update();
            int ended = sessions.revokeMembers(stored.id());
            audit.record(actor, AuditEntry.of(AuditAction.PERMISSION, MENU, stored.id(), code).reason(reason)
                    .summary("메뉴·버튼 권한 변경 (종료한 세션 " + ended + "개)")
                    .change("allow", joined(minus(current.keys(), next.keys())), joined(minus(next.keys(), current.keys())))
                    .change("deny", joined(minus(current.denies(), next.denies())), joined(minus(next.denies(), current.denies()))));
            return code;
        });
    }

    /** 그룹 상세에서 등록된 대상의 권한 예외를 조회한다. */
    public java.util.List<RoleObjectScope.Target> scopes(String code, String text) {
        return guard.read("role-groups:view", actor -> scopes.search(actor, code, text));
    }

    /** 대상별 규칙의 변경은 전체 권한과 별도로 검사하고 보안 세대·감사를 함께 확정한다. */
    public void changeScope(String code, long revision, UUID object, Map<String, Object> body) {
        guard.change("role-groups:scope", actor -> {
            actor.require(GRANT);
            var stored = open(actor, code, revision);
            var input = InputDocument.of(body);
            var keys = Set.copyOf(input.texts("keys", 3, 128));
            var denies = Set.copyOf(input.texts("denies", 3, 128));
            String reason = input.text("reason", 500);
            if (input.valid() && reason.length() < 2) input.reject("reason", "변경 사유를 입력하세요.");
            input.finish();
            var target = scopes.lock(actor, code, object);
            if (keys.equals(target.keys()) && denies.equals(target.denies())) {
                throw SafeFailure.rejected("ROLE.UNCHANGED", "바뀐 권한이 없습니다.");
            }
            // 거부 해제도 다른 그룹의 권한을 되살리므로 부여와 같은 한도를 적용한다.
            if (!actor.permissions().containsAll(keys)
                    || !actor.permissions().containsAll(minus(target.denies(), denies))) {
                throw SafeFailure.forbidden("ROLE.GRANT_BEYOND", "내게 없는 권한은 다른 그룹에 줄 수 없습니다.");
            }
            scopes.store(stored.id(), target, keys, denies);
            db.sql("UPDATE admin_role SET updated_by = :actor, updated_at = " + RowRevision.TOUCHED + " WHERE role_id = :id")
                    .param("actor", actor.userId()).param("id", stored.id()).update();
            int ended = sessions.revokeMembers(stored.id());
            audit.record(actor, AuditEntry.of(AuditAction.PERMISSION, MENU, stored.id(), code).reason(reason)
                    .summary("대상 범위 변경 (종료한 세션 " + ended + "개)").change("object", null, object.toString())
                    .change("allow", joined(target.keys()), joined(keys)).change("deny", joined(target.denies()), joined(denies)));
            return code;
        });
    }

    /** 제품에 있는 권한인지, 조회 없이 버튼 권한만 준 메뉴가 없는지 확인한다. */
    private void check(Grants next, InputDocument input) {
        var known = Set.copyOf(db.sql("SELECT action_code FROM admin_menu_action").query(String.class).list());
        for (String key : next.keys()) {
            if (!known.contains(key)) {
                input.reject("keys", "없는 권한입니다. 화면을 새로 고친 뒤 다시 저장하세요.");
            } else if (next.denies().contains(key)) {
                input.reject("denies", "같은 권한을 허용과 거부로 함께 둘 수 없습니다.");
            } else if (!next.keys().contains(view(key))) {
                input.reject("keys", "조회 권한 없이 다른 권한만 줄 수 없습니다.");
            }
        }
        if (!known.containsAll(next.denies())) {
            input.reject("denies", "없는 권한입니다. 화면을 새로 고친 뒤 다시 저장하세요.");
        }
    }

    /** 그룹을 중지하거나 다시 사용한다. 쓰는 계정이 있으면 중지하지 않는다. */
    public void status(String code, long revision, boolean enabled, Map<String, Object> body) {
        guard.change(STATUS, actor -> {
            var stored = open(actor, code, revision);
            var input = InputDocument.of(body);
            String reason = input.optionalText("reason", 500);
            input.finish();
            if (stored.enabled() == enabled) {
                throw SafeFailure.conflict();
            }
            requireUnused(stored, enabled);
            db.sql("UPDATE admin_role SET enabled = :enabled, updated_by = :actor, updated_at = " + RowRevision.TOUCHED
                            + " WHERE role_id = :id")
                    .param("enabled", enabled).param("actor", actor.userId()).param("id", stored.id()).update();
            sessions.revokeMembers(stored.id());
            audit.record(actor, AuditEntry.of(AuditAction.STATUS, MENU, stored.id(), code).reason(reason)
                    .summary(enabled ? "권한 그룹 재사용" : "권한 그룹 사용 중지")
                    .change("enabled", stored.enabled(), enabled));
            return code;
        });
    }

    /** 그룹을 폐기한다. 이력이 가리키는 행은 남기고 권한과 배정만 지운다. 본인 비밀번호를 다시 확인한다. */
    public void delete(String code, long revision, char[] password, Map<String, Object> body) {
        guard.confirmed(DELETE, password, actor -> {
            var stored = open(actor, code, revision);
            var input = InputDocument.of(body);
            String reason = input.optionalText("reason", 500);
            input.finish();
            if (db.sql("SELECT built_in FROM admin_role WHERE role_id=:id")
                    .param("id",stored.id()).query(Boolean.class).single()) {
                throw SafeFailure.rejected("ROLE.BUILT_IN", "기본 제공 그룹은 삭제할 수 없습니다. 쓰지 않으려면 사용 중지하세요.");
            }
            requireUnused(stored, false);
            db.sql("DELETE FROM admin_role_permission WHERE role_id = :id").param("id", stored.id()).update();
            db.sql("UPDATE admin_role SET state = 'RETIRED', enabled = false, updated_by = :actor, updated_at = "
                            + RowRevision.TOUCHED + " WHERE role_id = :id")
                    .param("actor", actor.userId()).param("id", stored.id()).update();
            audit.record(actor, AuditEntry.of(AuditAction.DELETE, MENU, stored.id(), code).reason(reason)
                    .summary("권한 그룹 삭제").change("name", stored.name(), null));
            return code;
        });
    }

    /** 계정이 쓰는 그룹을 중지하면 그 계정은 로그인할 수 없게 된다. 계정을 먼저 옮기게 한다. */
    private void requireUnused(Stored stored, boolean enabled) {
        if (!enabled && stored.accounts() > 0) {
            throw SafeFailure.rejected("ROLE.IN_USE", "계정 " + stored.accounts()
                    + "개가 이 그룹을 사용 중입니다. [사용자 관리]에서 계정의 권한 그룹을 먼저 바꾸세요.");
        }
    }

    /** 조회 권한으로 선택 그룹에 실제 허용된 결재 기능을 확인한다. */
    public java.util.List<GroupApprovalPolicies.Rule> policies(String code) {
        return guard.read("role-groups:view", actor -> {
            var id = JdbcRows.existing(db.sql("""
                    SELECT role_id FROM admin_role
                     WHERE environment=:env AND role_code=:code AND state='ACTIVE'
                    """).param("env",actor.environment()).param("code",code).query(UUID.class).optional());
            boolean editable = actor.can(GRANT) && access.granted(actor.userId()).containsAll(access.grantedBy(id));
            return policies.list(actor, code, editable);
        });
    }

    /** 행위 위임과 같은 잠금·버전·세션 회수 경계에서 결재 설정 한 건을 저장한다. */
    public void changePolicy(String code, long revision, Map<String,Object> body) {
        guard.change(GRANT, actor -> {
            var stored = lock(code);
            RowRevision.require(stored.revision(), revision);
            if (!access.granted(actor.userId()).containsAll(access.grantedBy(stored.id())))
                throw SafeFailure.forbidden();
            var update = policies.change(actor, stored.id(), code, body);
            db.sql("UPDATE admin_role SET updated_by=:actor, updated_at=" + RowRevision.TOUCHED + " WHERE role_id=:id")
                    .param("actor",actor.userId()).param("id",stored.id()).update();
            int ended = sessions.revokeMembers(stored.id());
            audit.record(actor, AuditEntry.of(AuditAction.PERMISSION,MENU,stored.id(),code).reason(update.reason())
                    .summary("기능별 승인 정책 변경 (종료한 세션 " + ended + "개)")
                    .change(update.before().action(),update.before().toString(),update.after().toString()));
            return code;
        });
    }

    /** 고칠 그룹을 잠그고 최신 상태인지, 요청자가 다룰 수 있는 그룹인지 확인한다. */
    private Stored open(ManagementActor actor, String code, long revision) {
        var stored = lock(code);
        RowRevision.require(stored.revision(), revision);
        if (code.equals(RoleGroupQuery.ADMINISTRATORS)) {
            throw SafeFailure.rejected("ROLE.LOCKED", "시스템 관리자 그룹은 항상 전체 권한이며 바꿀 수 없습니다.");
        }
        if (!access.granted(actor.userId()).containsAll(access.grantedBy(stored.id()))) {
            throw SafeFailure.forbidden("ROLE.BEYOND", "내 권한보다 넓은 권한 그룹은 바꿀 수 없습니다.");
        }
        return stored;
    }

    private Stored lock(String code) {
        UUID id = JdbcRows.existing(db.sql("SELECT role_id FROM admin_role WHERE environment = :env AND role_code = :code AND state = 'ACTIVE'"
                        + " FOR UPDATE")
                .param("env", environment).param("code", code).query(UUID.class).optional());
        return db.sql("SELECT r.name, r.description, r.enabled, " + RoleGroupQuery.ACCOUNTS + " AS accounts, "
                        + RowRevision.column("r") + " AS revision FROM admin_role r WHERE r.role_id = :id").param("id", id)
                .query((r, _) -> new Stored(id, r.getString(1), r.getString(2), r.getBoolean(3), r.getInt(4), r.getLong(5)))
                .single();
    }

    private Grants read(UUID role) {
        return new Grants(keys(role, "ALLOW"), keys(role, "DENY"));
    }

    private Set<String> keys(UUID role, String effect) {
        return Set.copyOf(db.sql("SELECT action_code FROM admin_role_permission WHERE role_id = :role AND effect = :effect"
                        + " AND scope_kind = 'ALL' AND scope_ref IS NULL")
                .param("role", role).param("effect", effect).query(String.class).list());
    }

    /** 권한 키가 속한 메뉴는 설치 자료에서 찾는다. 화면이 보낸 값으로 메뉴를 정하지 않는다. */
    private void store(UUID role, Grants grants) {
        // 이 편집기는 전체 범위만 읽는다. 개별 대상의 명시 거부까지 삭제하면 권한이 넓어진다.
        db.sql("DELETE FROM admin_role_permission WHERE role_id = :role AND scope_kind = 'ALL' AND scope_ref IS NULL")
                .param("role", role).update();
        insert(role, "ALLOW", grants.keys());
        insert(role, "DENY", grants.denies());
    }

    private void insert(UUID role, String effect, Collection<String> keys) {
        int saved = db.sql("""
                INSERT INTO admin_role_permission (role_id, menu_code, action_code, effect, scope_kind)
                SELECT :role, menu_code, action_code, :effect, 'ALL' FROM admin_menu_action WHERE action_code = ANY(:keys)
                """).param("role", role).param("effect", effect).param("keys", keys.toArray(String[]::new)).update();
        if (saved != keys.size()) {
            throw SafeFailure.conflict();
        }
    }

    private static Set<String> minus(Set<String> from, Set<String> other) {
        var rest = new HashSet<>(from);
        rest.removeAll(other);
        return rest;
    }

    private static String joined(Set<String> keys) {
        return keys.isEmpty() ? null : String.join(", ", keys.stream().sorted().toList());
    }

    private static String view(String key) {
        int separator = key.indexOf(':');
        return separator < 0 ? key : key.substring(0, separator) + ":view";
    }

    /** 허용과 거부 권한 묶음이다. 같은 키가 양쪽에 있을 수 없다. */
    private record Grants(Set<String> keys, Set<String> denies) {
        private Grants {
            keys = Set.copyOf(keys);
            denies = Set.copyOf(denies);
        }
    }

    /** 잠근 시점의 그룹 상태다. */
    private record Stored(UUID id, String name, String description, boolean enabled, int accounts, long revision) {}
}
