package io.utililabs.jag.admin.identity.account;

import io.utililabs.jag.shared.JdbcRows;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.function.Function;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import io.utililabs.jag.admin.identity.account.AccountSetupLinks.Delivery;
import io.utililabs.jag.admin.identity.MyAccountService;
import io.utililabs.jag.admin.session.AdminSessionService;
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
 * 관리자 계정을 등록하고 고친다. 비밀번호는 받지 않고 본인에게 일회용 설정 링크를 보내 직접 정하게 한다.
 * 그룹·기간·사용 여부가 바뀌면 보안 세대를 올려 모든 인스턴스의 세션이 다음 요청부터 끊긴다.
 */
public final class AdminAccountService {
    private static final String EDIT = "admin-accounts:edit";
    private static final String ASSIGN = "admin-accounts:grant";
    private static final String STOP = "admin-accounts:status";
    private static final String MENU = "admin-accounts";
    private static final Pattern LOGIN = Pattern.compile("[a-z][a-z0-9._-]{2,31}");
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final PersonalDataProtection personal;
    private final AdminSessionService sessions;
    private final AdminAccountAuthority authority;
    private final AdministrationAudit audit;
    private final AccountSetupLinks links;
    private final String environment;

    AdminAccountService(ManagementGuard guard, JdbcClient db, PersonalDataProtection personal,
                        AdminSessionService sessions, AdminAccountAuthority authority, AdministrationAudit audit,
                        AccountSetupLinks links, String environment) {
        this.guard = guard;
        this.db = db;
        this.personal = personal;
        this.sessions = sessions;
        this.authority = authority;
        this.audit = audit;
        this.links = links;
        this.environment = environment;
    }

    /** 현재 설치의 전달 정책이다. 계정 조회 권한을 확인한 뒤 호출한다. */
    public AccountSetupLinks.Policy policy() {
        return links.policy();
    }

    /** 링크를 직접 전달하는 경로에서는 조치 권한과 작업자 재인증이 둘 다 필요하다. */
    public Saved register(Map<String, Object> body, boolean confirmed, char[] password) {
        record Registered(String login, String email, String token, boolean direct) {
            @Override
            public String toString() {
                return "Registered[protected]";
            }
        }
        Function<ManagementActor, Registered> command = actor -> {
            actor.require(ASSIGN);
            var input = InputDocument.of(body);
            String login = input.matching("login", LOGIN, 32, "영문 소문자로 시작하고 소문자·숫자와 . _ - 로 3~32자 입력하세요.");
            var access = Access.read(input);
            boolean direct = access.enabled() && links.check();
            var person = Person.read(input, true, access.enabled() && !direct);
            if (direct != confirmed) {
                throw SafeFailure.conflict("ACCOUNT.POLICY", "계정 등록 화면을 다시 열고 전달 방법을 확인하세요.");
            }
            if (direct) actor.require("admin-accounts:operate");
            UUID role = role(actor, access.group(), input);
            if (input.valid()) {
                unique(input, login, person.employeeNo());
            }
            input.finish();
            UUID user = UUID.randomUUID();
            db.sql("""
                    INSERT INTO admin_user (user_id, login_id, enabled, state, password_changed_at, password_expires_at, created_by)
                    VALUES (:id, :login, :enabled, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, :actor)
                    """).param("id", user).param("login", login).param("enabled", access.enabled())
                    .param("actor", actor.userId()).update();
            var entry = store(user, person, AuditEntry.of(AuditAction.SAVE, MENU, user, login).summary(direct ? "관리자 계정 등록 및 설정 링크 직접 전달 발급" : "관리자 계정 등록"));
            assign(user, role, access, null);
            audit.record(actor, entry.change("group", null, access.group()).change("enabled", null, access.enabled())
                    .change("validFrom", null, access.from()).change("validTo", null, access.to()));
            // 사용 중지로 등록한 계정에는 링크를 만들지 않는다. 사용을 재개한 뒤 비밀번호 초기화로 보낸다.
            return new Registered(login, person.email(), access.enabled() ? sessions.issueSetup(user) : null, direct);
        };
        var registered = confirmed ? guard.confirmed(EDIT, password, command) : guard.change(EDIT, command);
        return new Saved(registered.login(), links.deliver(registered.login(), registered.email(),
                registered.token(), registered.direct()));
    }

    /** 계정을 고친다. 보내지 않은 개인정보는 그대로 둔다. 가린 값을 되돌려 보내 원문을 덮어쓰지 않도록 화면은 바뀐 칸만 보낸다. */
    public Saved edit(String login, long revision, Map<String, Object> body) {
        return guard.change(EDIT, actor -> {
            var stored = lock(db, login, environment);
            RowRevision.require(stored.revision(), revision);
            if (!authority.covers(actor, stored.id())) {
                throw SafeFailure.forbidden("ACCOUNT.BEYOND", AdminAccountAuthority.BEYOND);
            }
            var input = InputDocument.of(body);
            var person = Person.read(input, false, false);
            var access = Access.read(input);
            boolean reassigned = !access.sameAssignment(stored);
            if (reassigned) actor.require(ASSIGN);
            boolean moved = reassigned || access.enabled() != stored.enabled();
            // 같은 그룹도 만료 기간 연장이나 재개로 권한을 다시 얻을 수 있으므로 부여 한도를 재검사한다.
            UUID role = moved ? role(actor, access.group(), input) : stored.role();
            if (input.valid() && person.employeeNo() != null) {
                uniqueEmployee(input, person.employeeNo(), stored.id());
            }
            input.finish();
            if (moved) {
                protect(actor, stored);
            }
            if (stored.enabled() && !access.enabled()) {
                actor.require(STOP);
            }
            var entry = store(stored.id(), person,
                    AuditEntry.of(AuditAction.SAVE, MENU, stored.id(), login).summary("관리자 계정 수정"));
            db.sql("UPDATE admin_user SET enabled = :enabled, auth_epoch = auth_epoch + CASE WHEN :moved THEN 1 ELSE 0 END, "
                            + "updated_by = :actor, updated_at = " + RowRevision.TOUCHED + " WHERE user_id = :id")
                    .param("enabled", access.enabled()).param("moved", moved).param("actor", actor.userId())
                    .param("id", stored.id()).update();
            if (moved) {
                if (reassigned) assign(stored.id(), role, access, stored.assignment());
                sessions.revokeAll(stored.id());
            }
            audit.record(actor, entry.change("group", stored.group(), access.group())
                    .change("enabled", stored.enabled(), access.enabled())
                    .change("validFrom", instant(stored.from()), instant(access.from()))
                    .change("validTo", instant(stored.to()), instant(access.to())));
            return new Saved(login, null);
        });
    }

    private static Object instant(OffsetDateTime time) {
        return time == null ? null : time.toInstant();
    }

    /** 본인이나 마지막 관리자의 접근 권한을 바꾸면 되돌릴 사람이 남지 않을 수 있다. */
    private void protect(ManagementActor actor, Stored stored) {
        if (stored.id().equals(actor.userId()) || authority.lastAdministrator(stored.id())) {
            throw SafeFailure.rejected("ACCOUNT.PROTECTED", "본인·마지막 시스템 관리자의 권한 그룹·사용 여부·권한 기간은 변경할 수 없습니다.");
        }
    }

    /** 사용 중이면서 요청자가 줄 수 있는 그룹만 배정한다. 입력이 이미 틀렸으면 조회하지 않는다. */
    private UUID role(ManagementActor actor, String group, InputDocument input) {
        if (!input.valid()) {
            return null;
        }
        var role = db.sql("""
                SELECT role_id FROM admin_role
                 WHERE role_code = :code AND environment = :env AND enabled AND state = 'ACTIVE'
                """).param("code", group).param("env", environment).query(UUID.class).optional();
        if (role.isEmpty()) {
            input.reject("group", "사용 중인 권한 그룹을 선택하세요.");
            return null;
        }
        if (!authority.assignable(actor, role.get())) {
            throw SafeFailure.forbidden("ACCOUNT.GROUP_BEYOND", "내 권한보다 넓은 권한 그룹은 줄 수 없습니다.");
        }
        return role.get();
    }

    private void unique(InputDocument input, String login, String employeeNo) {
        if (db.sql("SELECT EXISTS (SELECT 1 FROM admin_user WHERE login_id = :login)").param("login", login)
                .query(Boolean.class).single()) {
            input.reject("login", "이미 사용 중이거나 삭제된 로그인 ID입니다.");
        }
        uniqueEmployee(input, employeeNo, new UUID(0, 0));
    }

    private void uniqueEmployee(InputDocument input, String employeeNo, UUID self) {
        if (db.sql("SELECT EXISTS (SELECT 1 FROM admin_user WHERE employee_no_bidx = ANY(:index) AND user_id <> :self)")
                .param("index", personal.candidates(Field.EMPLOYEE_NO, employeeNo)).param("self", self)
                .query(Boolean.class).single()) {
            input.reject("employeeNo", "같은 사번의 계정이 이미 있습니다.");
        }
    }

    /** 보낸 칸만 새 키로 보호해 저장한다. 작업 이력에는 원문 대신 바뀐 칸 이름만 남긴다. */
    private AuditEntry store(UUID user, Person person, AuditEntry entry) {
        entry = store(user, Field.NAME, "employee_name", person.name(), true, entry);
        entry = store(user, Field.EMPLOYEE_NO, "employee_no", person.employeeNo(), person.employeeNo() != null, entry);
        entry = store(user, Field.EMAIL, "email", person.email(), person.changesEmail(), entry);
        entry = store(user, Field.PHONE, "phone", person.phone(), person.changesPhone(), entry);
        return store(user, Field.ORGANIZATION, "org", person.organization(), person.changesOrganization(), entry);
    }

    private AuditEntry store(UUID user, Field field, String column, String value, boolean sent, AuditEntry entry) {
        if (!sent) {
            return entry;
        }
        byte[] before = db.sql("SELECT " + column + "_enc FROM admin_user WHERE user_id = :id").param("id", user)
                .query((r, _) -> Optional.ofNullable(r.getBytes(1))).single().orElse(null);
        if (Objects.equals(personal.open(field, user, before), value)) {
            return entry;
        }
        var sealed = personal.seal(field, user, value);
        db.sql("UPDATE admin_user SET " + column + "_enc = :cipher, " + column + "_bidx = :index WHERE user_id = :id")
                .param("cipher", sealed.cipher(), Types.BINARY).param("index", sealed.index(), Types.BINARY)
                .param("id", user).update();
        return entry.change(column, before == null ? "없음" : "보호됨", value == null ? "삭제" : "변경됨");
    }

    /** 현재 환경의 전체 범위 배정만 교체한다. 다른 환경과 대상별 배정은 유지한다. */
    private void assign(UUID user, UUID role, Access access, UUID original) {
        if (original != null) {
            // 콘솔이 표시한 한 배정만 교체한다. 숨은 배정의 명시 거부·시작일을 잃지 않는다.
            int removed = db.sql("""
                    DELETE FROM admin_user_role WHERE user_id = :user AND assignment_id = :assignment
                      AND scope_type = 'ALL' AND scope_id IS NULL
                    """).param("user", user).param("assignment", original).update();
            if (removed != 1) throw SafeFailure.conflict();
        }
        db.sql("""
                INSERT INTO admin_user_role (assignment_id, user_id, role_id, scope_type, valid_from, valid_to)
                VALUES (:id, :user, :role, 'ALL', :from, :to)
                """).param("id", UUID.randomUUID()).param("user", user).param("role", role)
                .param("from", access.from()).param("to", access.to(), Types.TIMESTAMP_WITH_TIMEZONE).update();
    }

    /** 변경할 계정을 잠그고 현재 배정과 함께 읽는다. 삭제했거나 없는 계정은 구별하지 않는다. */
    static Stored lock(JdbcClient db, String login, String environment) {
        var locked = JdbcRows.existing(db.sql("SELECT user_id FROM admin_user WHERE login_id = :login AND state = 'ACTIVE' FOR UPDATE")
                .param("login", login).query(UUID.class).optional());
        return db.sql("SELECT u.enabled, u.locked_until > CURRENT_TIMESTAMP AS locked, g.assignment_id, g.role_id, g.role_code, "
                        + "g.valid_from, g.valid_to, " + RowRevision.column("u") + " AS revision FROM admin_user u "
                        + """
                        LEFT JOIN LATERAL (
                            SELECT ur.assignment_id, ur.role_id, r.role_code, ur.valid_from, ur.valid_to
                              FROM admin_user_role ur JOIN admin_role r ON r.role_id = ur.role_id
                             WHERE ur.user_id = u.user_id AND ur.scope_type = 'ALL' AND ur.scope_id IS NULL AND r.environment = :env
                             ORDER BY ur.valid_from DESC, r.role_code, ur.assignment_id LIMIT 1) g ON true
                         WHERE u.user_id = :id
                        """).param("env", environment).param("id", locked)
                .query((r, _) -> new Stored(locked, r.getBoolean("enabled"), r.getBoolean("locked"),
                        r.getObject("assignment_id", UUID.class), r.getObject("role_id", UUID.class), r.getString("role_code"),
                        r.getObject("valid_from", OffsetDateTime.class), r.getObject("valid_to", OffsetDateTime.class),
                        r.getLong("revision")))
                .single();
    }

    /** 잠근 시점의 계정 상태다. */
    record Stored(UUID id, boolean enabled, boolean locked, UUID assignment, UUID role, String group, OffsetDateTime from,
                  OffsetDateTime to, long revision) {}

    /** 개인정보 입력이다. 등록에는 이름·사번이 필요하고 이메일 발급일 때만 주소도 필요하다. */
    private record Person(String name, String employeeNo, String email, boolean changesEmail, String phone,
                          boolean changesPhone, String organization, boolean changesOrganization) {
        static Person read(InputDocument input, boolean registering, boolean emailRequired) {
            String employee = registering || input.has("employeeNo") ? input.text("employeeNo", 64) : null;
            String guide = "이메일 형식이 올바르지 않습니다.";
            // 메일이 전혀 없는 설치에서는 연락처 없이도 발급·초기화할 수 있다.
            String email = emailRequired ? input.matching("email", MyAccountService.EMAIL, 254, guide)
                    : input.optionalMatching("email", MyAccountService.EMAIL, 254, guide);
            return new Person(input.text("name", 80), employee, email, registering || input.has("email"),
                    input.optionalMatching("phone", MyAccountService.PHONE, 32, "전화번호는 숫자와 + ( ) . - 로 3~32자 입력하세요."),
                    registering || input.has("phone"), input.optionalText("organization", 80),
                    registering || input.has("organization"));
        }
    }

    /** 권한 그룹과 사용 기간 입력이다. 종료 시각은 포함하지 않는다. */
    private record Access(String group, OffsetDateTime from, OffsetDateTime to, boolean enabled) {
        static Access read(InputDocument input) {
            var access = new Access(input.text("group", 64), input.optionalInstant("validFrom"),
                    input.optionalInstant("validTo"), input.flag("enabled"));
            if (access.from == null) {
                input.reject("validFrom", "권한 시작일을 입력하세요.");
            } else if (access.to != null && !access.to.isAfter(access.from)) {
                input.reject("validTo", "권한 종료일은 시작일보다 뒤여야 합니다.");
            }
            return access;
        }

        boolean sameAssignment(Stored stored) {
            return Objects.equals(group, stored.group())
                    && Objects.equals(instant(from), instant(stored.from())) && Objects.equals(instant(to), instant(stored.to()));
        }
    }

    /**
     * 저장 결과다.
     *
     * @param delivery 설정 링크를 보냈을 때의 결과. 보낼 일이 없으면 null이다
     */
    public record Saved(String login, Delivery delivery) {}
}
