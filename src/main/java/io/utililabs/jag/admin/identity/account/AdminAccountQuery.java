package io.utililabs.jag.admin.identity.account;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.shared.excel.ListReport;
import io.utililabs.jag.shared.excel.ExcelTable;
import static io.utililabs.jag.shared.excel.ListReport.column;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.JsonIgnore;
import io.utililabs.jag.admin.identity.PersonalMask;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection.Field;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListQuery;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.RowRevision;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 관리자 계정을 읽는다. 타인의 사번·이메일·휴대폰은 가려서 돌려주고, 보호한 칸은 정확히 일치할 때만 찾으며 정렬하지 않는다.
 * 삭제한 계정은 목록과 상세에 나오지 않는다.
 */
public final class AdminAccountQuery implements ListReport<AdminAccountQuery.Row> {
    private static final Logger LOG = LoggerFactory.getLogger(AdminAccountQuery.class);
    private static final String STATE = "(CASE WHEN NOT u.enabled THEN 'DISABLED'"
            + " WHEN u.locked_until > CURRENT_TIMESTAMP THEN 'LOCKED' ELSE 'ACTIVE' END)";
    /** 계정마다 그룹 하나를 배정한다. 시작 전이거나 끝난 배정도 화면에서 고칠 수 있게 함께 읽는다. */
    private static final String SOURCE = """
            admin_user u LEFT JOIN LATERAL (
                SELECT r.role_id, r.role_code, r.name, ur.valid_from, ur.valid_to
                  FROM admin_user_role ur JOIN admin_role r ON r.role_id = ur.role_id
                 WHERE ur.user_id = u.user_id AND ur.scope_type = 'ALL' AND ur.scope_id IS NULL AND r.environment = :env
                 ORDER BY ur.valid_from DESC, r.role_code, ur.assignment_id LIMIT 1) g ON true
            """;
    private static final ListSchema LIST = new ListSchema("-updatedAt", "u.user_id",
            ListField.exact("login", "u.login_id"),
            ListField.external("name"),
            ListField.external("employeeNo"),
            ListField.external("organization"),
            ListField.external("email"),
            ListField.external("phone"),
            ListField.exact("group", "g.role_code"),
            ListField.exact("state", STATE),
            ListField.flag("mfa", "u.mfa_enabled"),
            ListField.time("lastLogin", "u.last_login_at"),
            ListField.time("passwordChangedAt", "u.password_changed_at"),
            ListField.time("passwordExpiresAt", "u.password_expires_at"),
            ListField.external("createdBy"),
            ListField.time("createdAt", "u.created_at"),
            ListField.external("updatedBy"),
            ListField.time("updatedAt", "COALESCE(u.updated_at, u.created_at)"));
    private final JdbcClient db;
    private final PersonalDataProtection personal;
    private final AdministratorDirectory directory;
    private final AdminSessionService sessions;
    private final AdminAccountAuthority authority;
    private final String environment;

    AdminAccountQuery(JdbcClient db, PersonalDataProtection personal, AdministratorDirectory directory,
                      AdminSessionService sessions, AdminAccountAuthority authority, String environment) {
        this.db = db;
        this.personal = personal;
        this.directory = directory;
        this.sessions = sessions;
        this.authority = authority;
        this.environment = environment;
    }

    /** 조건에 맞는 계정 한 페이지를 읽는다. */
    public PageResult<Row> list(ManagementActor actor,Map<String, List<String>> request) {
        return select(actor,request,null);
    }

    /** 등록된 서버 목록과 동일한 권한 키를 쓴다. */
    @Override public String menu() { return "admin-accounts"; }

    /** 한글 메뉴명을 보고서에 함께 표시한다. */
    @Override public String title() { return "사용자 관리"; }

    /** 화면의 다운로드 사유 정책을 서버에서도 강제한다. */
    @Override public boolean reasonRequired() { return true; }

    /** 보고용 목록의 공개 열만 허용한다. */
    @Override public List<ExcelTable.Column<Row>> columns(java.util.function.BiFunction<String,String,String> label) {
        return List.of(
                column("로그인 ID",25,element -> element.login()),
                column("직원명",24,r -> r.name()==null ? r.login() : r.name()),
                column("권한 그룹",40,r -> r.group()==null ? null : (r.groupName()==null ? r.group() : r.groupName())+" ("+r.group()+")"),
                column("계정 상태",19,r -> label.apply("ACCOUNT",r.state())),
                column("최근 로그인",24,r -> ListReport.time(r.lastLogin())),
                column("등록자",24,element -> element.createdBy()),
                column("등록일시",24,r -> ListReport.time(r.createdAt())),
                column("수정자",24,element -> element.updatedBy()),
                column("수정일시",24,r -> ListReport.time(r.updatedAt())));
    }

    /** 마스킹과 검색 조건을 동일하게 유지하고 현재 페이지 제한만 제거한다. */
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> request,int maximum) {
        return select(actor,request,maximum).items();
    }

    private PageResult<Row> select(ManagementActor actor,Map<String,List<String>> request,Integer maximum) {
        var query = LIST.read(request).and("u.state = 'ACTIVE'").bind("env", environment)
                .administrator("createdBy", "u.created_by", "u.created_at", directory)
                .administrator("updatedBy", "u.updated_by", "u.updated_at", directory);
        protectedMatch(query, "name", Field.NAME, "employee_name_bidx");
        protectedMatch(query, "employeeNo", Field.EMPLOYEE_NO, "employee_no_bidx");
        protectedMatch(query, "organization", Field.ORGANIZATION, "org_bidx");
        protectedMatch(query, "email", Field.EMAIL, "email_bidx");
        protectedMatch(query, "phone", Field.PHONE, "phone_bidx");
        var page = query.pageOrExport(db, "u.user_id, u.login_id, u.employee_name_enc, g.role_code, g.name AS role_name, "
                + STATE + " AS state, u.mfa_enabled, u.last_login_at, u.created_at, u.created_by, u.updated_at, u.updated_by",
                SOURCE, (r,_) -> row(r,actor.userId()),maximum);
        var names = directory.labels(page.items().stream().flatMap(row -> Stream.of(row.creator(), row.editor()))
                .filter(Objects::nonNull).collect(Collectors.<UUID>toSet()));
        return page.map(row -> row.named(names));
    }

    /** 키를 교체하는 동안 이전 색인으로 저장된 계정도 찾는다. column은 고정된 색인 열만 받는다. */
    private void protectedMatch(ListQuery query, String key, Field field, String column) {
        query.value(key).ifPresent(text ->
                query.and("u." + column + " = ANY(:" + key + "_index)", key + "_index", personal.candidates(field, text)));
    }

    private Row row(ResultSet r, UUID viewer) throws SQLException {
        UUID id = JdbcRows.required(r, "user_id", UUID.class);
        String login = r.getString("login_id");
        String name = readable(id, login, r.getBytes("employee_name_enc"));
        if (!id.equals(viewer)) name = io.utililabs.jag.admin.identity.PersonalMask.name(name);
        return new Row(login, name, r.getString("role_code"),
                r.getString("role_name"), r.getString("state"), r.getBoolean("mfa_enabled"), time(r, "last_login_at"),
                time(r, "created_at"), r.getObject("created_by", UUID.class), null,
                time(r, "updated_at"), r.getObject("updated_by", UUID.class), null);
    }

    /** 한 계정의 이름을 열 수 없어도 목록은 보여 준다. 상세는 잘못된 값으로 덮어쓰지 않도록 오류로 알린다. */
    private String readable(UUID id, String login, byte[] stored) {
        try {
            return personal.open(Field.NAME, id, stored);
        } catch (IllegalStateException unreadable) {
            LOG.warn("계정 이름을 열 수 없습니다. 계정 {}", login);
            return null;
        }
    }

    private static Instant time(ResultSet r, String column) throws SQLException {
        var value = JdbcRows.value(r, column, OffsetDateTime.class);
        return value == null ? null : value.toInstant();
    }

    /** 계정 하나의 상태와 요청자가 할 수 있는 일을 읽는다. */
    public Detail find(ManagementActor actor, String login) {
        var found = JdbcRows.existing(db.sql("SELECT u.*, g.role_code, g.name AS role_name, g.valid_from, g.valid_to, "
                        + "u.locked_until > CURRENT_TIMESTAMP AS locked, "
                        + "COALESCE(u.password_expires_at <= CURRENT_TIMESTAMP, false) OR u.password_hash IS NULL AS must_change, "
                        + RowRevision.column("u") + " AS revision FROM " + SOURCE
                        + " WHERE u.login_id = :login AND u.state = 'ACTIVE'")
                .param("env", environment).param("login", login).query((row, _) -> detail(row, actor.userId())).optional());
        return found.judged(sessions.live(found.id()).size(), found.id().equals(actor.userId()),
                authority.lastAdministrator(found.id()),
                authority.covers(actor, found.id()) ? null : AdminAccountAuthority.BEYOND);
    }

    private Detail detail(ResultSet r, UUID viewer) throws SQLException {
        UUID id = JdbcRows.required(r, "user_id", UUID.class);
        boolean own = id.equals(viewer);
        String employee = personal.open(Field.EMPLOYEE_NO, id, r.getBytes("employee_no_enc"));
        String email = personal.open(Field.EMAIL, id, r.getBytes("email_enc"));
        String phone = personal.open(Field.PHONE, id, r.getBytes("phone_enc"));
        return new Detail(id, r.getString("login_id"), personal.open(Field.NAME, id, r.getBytes("employee_name_enc")),
                own ? employee : PersonalMask.employeeNo(employee),
                personal.open(Field.ORGANIZATION, id, r.getBytes("org_enc")),
                own ? email : PersonalMask.email(email),
                own ? phone : PersonalMask.phone(phone),
                r.getString("role_code"), r.getString("role_name"), time(r, "valid_from"), time(r, "valid_to"),
                r.getBoolean("enabled"), r.getBoolean("locked"), r.getInt("failed_count"), r.getBoolean("mfa_enabled"), 0,
                time(r, "password_changed_at"), time(r, "password_expires_at"), r.getBoolean("must_change"),
                time(r, "last_login_at"), false, false, null, r.getLong("revision"));
    }

    /** 목록 한 줄이다. 이름을 열 수 없으면 name이 null이다. 내부 식별자는 표시 이름을 찾는 데만 쓰고 응답에서 뺀다. */
    public record Row(String login, String name, String group, String groupName, String state, boolean mfa,
                      Instant lastLogin, Instant createdAt, @JsonIgnore UUID creator, String createdBy, Instant updatedAt,
                      @JsonIgnore UUID editor, String updatedBy) {
        private Row named(Map<UUID, String> names) {
            return new Row(login, name, group, groupName, state, mfa, lastLogin, createdAt, creator,
                    creator == null ? null : names.get(creator), updatedAt, editor,
                    editor == null ? null : names.get(editor));
        }
    }

    /**
     * 계정 상세다. 타인의 사번·이메일·전화번호는 가린 값이다.
     *
     * @param mustChange 다음 로그인 때 비밀번호를 바꿔야 하는지
     * @param self 로그인한 본인의 계정인지
     * @param lastAdministrator 중지·삭제·그룹 변경을 막아야 하는 마지막 시스템 관리자인지
     * @param restricted 요청자보다 권한이 넓어 조회만 할 수 있을 때의 사유. 아니면 null이다
     */
    public record Detail(@JsonIgnore UUID id, String login, String name, String employeeNo, String organization, String email,
                         String phone, String group, String groupName, Instant validFrom, Instant validTo,
                         boolean enabled, boolean locked, int failures, boolean mfa, int sessions,
                         Instant passwordChangedAt, Instant passwordExpiresAt, boolean mustChange, Instant lastLogin,
                         boolean self, boolean lastAdministrator, String restricted, long revision) {
        /** 본인 조회 시 포함하는 원문을 로그에 남기지 않는다. */
        @Override
        public String toString() {
            return "Detail[protected]";
        }

        private Detail judged(int active, boolean own, boolean last, String reason) {
            return new Detail(id, login, name, employeeNo, organization, email, phone, group, groupName, validFrom, validTo,
                    enabled, locked, failures, mfa, active, passwordChangedAt, passwordExpiresAt, mustChange, lastLogin,
                    own, last, reason, revision);
        }
    }
}
