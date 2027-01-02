package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.shared.excel.ListReport;
import io.utililabs.jag.shared.excel.ExcelTable;
import static io.utililabs.jag.shared.excel.ListReport.column;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.JsonIgnore;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 권한 그룹과 그룹별 허용·거부 권한을 읽는다. 삭제한 그룹은 나오지 않으며 계정 수는 사용 중인 계정만 센다. */
public final class RoleGroupQuery implements ListReport<RoleGroupQuery.Row> {
    /** 항상 전체 권한을 갖고 바꿀 수 없는 그룹이다. 여기가 줄어들면 아무도 권한을 되돌릴 수 없다. */
    static final String ADMINISTRATORS = "ADMIN";
    static final String ACCOUNTS = "(SELECT count(DISTINCT ur.user_id) FROM admin_user_role ur JOIN admin_user u ON u.user_id = ur.user_id"
            + " WHERE ur.role_id = r.role_id AND u.state = 'ACTIVE')";
    private static final ListSchema LIST = new ListSchema("id", "r.role_id",
            ListField.exact("id", "r.role_code"),
            ListField.text("name", "r.name"),
            ListField.text("description", "r.description").unsorted(),
            ListField.number("accounts", ACCOUNTS),
            ListField.flag("enabled", "r.enabled"),
            ListField.exact("application", RoleAuthorityEvidence.APPLICATION),
            ListField.external("createdBy"),
            ListField.time("createdAt", "r.created_at"),
            ListField.external("updatedBy"),
            ListField.time("updatedAt", "COALESCE(r.updated_at, r.created_at)"));
    private static final String COLUMNS = "r.role_id, r.role_code, r.name, r.description, r.enabled, r.built_in, " + ACCOUNTS
            + " AS accounts, r.created_at, r.created_by, r.updated_at, r.updated_by, " + RowRevision.column("r") + " AS revision";
    private static final String DETAILS = COLUMNS + ", " + RoleAuthorityEvidence.APPLICATION + " AS application";
    private final JdbcClient db;
    private final AdministratorDirectory directory;
    private final AdminAccessQuery access;
    private final String environment;

    RoleGroupQuery(JdbcClient db, AdministratorDirectory directory, AdminAccessQuery access, String environment) {
        this.db = db;
        this.directory = directory;
        this.access = access;
        this.environment = environment;
    }

    /** 조건에 맞는 그룹 한 페이지를 읽는다. */
    public PageResult<Row> list(Map<String, List<String>> request) {
        return select(request,null);
    }

    /** 등록된 서버 목록과 동일한 권한 키를 쓴다. */
    @Override public String menu() { return "role-groups"; }

    /** 한글 메뉴명을 보고서에 함께 표시한다. */
    @Override public String title() { return "권한 그룹 관리"; }

    /** 화면의 다운로드 사유 정책을 서버에서도 강제한다. */
    @Override public boolean reasonRequired() { return false; }

    /** 보고용 목록의 공개 열만 허용한다. */
    @Override public List<ExcelTable.Column<Row>> columns(java.util.function.BiFunction<String,String,String> label) {
        return List.of(
                column("그룹 ID",24,element -> element.id()),
                column("그룹 이름",34,element -> element.name()),
                column("계정 수",14,element -> element.accounts()),
                column("사용 여부",16,r -> r.enabled() ? "사용" : "미사용"),
                column("적용 상태",20,r -> label.apply("APPLY_STATE",r.application())),
                column("등록자",24,element -> element.createdBy()),
                column("등록일시",24,r -> ListReport.time(r.createdAt())),
                column("수정자",24,element -> element.updatedBy()),
                column("수정일시",24,r -> ListReport.time(r.updatedAt())));
    }

    /** 마스킹과 검색 조건을 동일하게 유지하고 현재 페이지 제한만 제거한다. */
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> request,int maximum) {
        return select(request,maximum).items();
    }

    private PageResult<Row> select(Map<String,List<String>> request,Integer maximum) {
        var page = LIST.read(request).and("r.environment = :env", "env", environment).and("r.state = 'ACTIVE'")
                .administrator("createdBy", "r.created_by", "r.created_at", directory)
                .administrator("updatedBy", "r.updated_by", "r.updated_at", directory)
                .pageOrExport(db, DETAILS, "admin_role r", RoleGroupQuery::row,maximum);
        var names = names(page.items());
        return page.map(row -> row.named(names));
    }

    /** 그룹 하나의 기본 정보를 읽는다. */
    public Row find(String id) {
        var row = JdbcRows.existing(db.sql("SELECT " + DETAILS + " FROM admin_role r WHERE r.environment = :env AND r.role_code = :id"
                        + " AND r.state = 'ACTIVE'")
                .param("env", environment).param("id", id).query(RoleGroupQuery::row).optional());
        return row.named(names(List.<Row>of(row)));
    }

    /** 모든 그룹의 허용·거부 권한을 읽는다. 그룹끼리 비교하는 화면에 쓰며 그룹 수가 적어 페이지를 나누지 않는다. */
    public List<Grants> grants() {
        return grants("", "");
    }

    /** 그룹 하나의 허용·거부 권한이다. */
    public Grants grants(String id) {
        return grants(" AND r.role_code = :id", id).stream().findFirst().orElseThrow(SafeFailure::missing);
    }

    private List<Grants> grants(String condition, String id) {
        var rows = db.sql("SELECT " + COLUMNS + ", NULL AS application, " + keys("ALLOW") + " AS allowed, " + keys("DENY") + " AS denied"
                        + " FROM admin_role r WHERE r.environment = :env AND r.state = 'ACTIVE'" + condition
                        + " ORDER BY r.role_code")
                .param("env", environment).param("id", id)
                .query((r, n) -> Map.entry(row(r, n), List.of(array(r, "allowed"), array(r, "denied")))).list();
        var names = names(rows.stream().map(element -> java.util.Objects.requireNonNull(element).getKey()).toList());
        return rows.stream().<Grants>map(entry -> {
            var row = java.util.Objects.requireNonNull(entry).getKey().named(names);
            return new Grants(row.id(), row.name(), row.enabled(), row.id().equals(ADMINISTRATORS), entry.getValue().get(0),
                    entry.getValue().get(1), row.accounts(), row.updatedBy() == null ? row.createdBy() : row.updatedBy(),
                    row.updatedAt() == null ? row.createdAt() : row.updatedAt(), row.revision());
        }).toList();
    }

    /** 효력은 이 클래스의 고정 값만 받는다. */
    private static String keys(String effect) {
        return "ARRAY(SELECT p.action_code FROM admin_role_permission p WHERE p.role_id = r.role_id AND p.effect = '" + effect
                + "' AND p.scope_kind = 'ALL' AND p.scope_ref IS NULL ORDER BY p.action_code)";
    }

    private static List<String> array(ResultSet r, String column) throws SQLException {
        return Arrays.stream((Object[]) r.getArray(column).getArray()).map(element -> element.toString()).toList();
    }

    /** 계정에 줄 수 있는 그룹 선택지다. 요청자의 권한보다 넓은 그룹은 표시하되 고를 수 없다. */
    public List<Option> options(ManagementActor actor) {
        Set<String> mine = access.granted(actor.userId());
        // 목록용 전체 범위 권한만 비교하면 개별 대상의 허용을 빠뜨린다. 저장 시와 같은 범위를 한 번에 조회한다.
        return db.sql("""
                SELECT r.role_code, r.name, r.enabled,
                       NOT EXISTS (SELECT 1 FROM admin_role_permission p
                                    WHERE p.role_id = r.role_id AND p.effect = 'ALLOW'
                                      AND NOT (p.action_code = ANY(:mine))) AS assignable
                  FROM admin_role r WHERE r.environment = :env AND r.state = 'ACTIVE'
                 ORDER BY r.role_code
                """).param("mine", mine.toArray(String[]::new)).param("env", environment)
                .query((row, _) -> new Option(row.getString("role_code"), row.getString("name"),
                        row.getBoolean("enabled"), row.getBoolean("assignable"))).list();
    }

    private Map<UUID, String> names(List<Row> rows) {
        return directory.labels(rows.stream().flatMap(row -> Stream.of(row.creator(), row.editor()))
                .filter(Objects::nonNull).collect(Collectors.<UUID>toSet()));
    }

    private static Row row(ResultSet r, int number) throws SQLException {
        return new Row(r.getString("role_code"), r.getString("name"), r.getString("description"), r.getBoolean("enabled"),
                r.getInt("accounts"), time(r, "created_at"), r.getObject("created_by", UUID.class), null,
                time(r, "updated_at"), r.getObject("updated_by", UUID.class), null, r.getLong("revision"), r.getString("application"),r.getBoolean("built_in"));
    }

    private static Instant time(ResultSet r, String column) throws SQLException {
        var value = JdbcRows.value(r, column, OffsetDateTime.class);
        return value == null ? null : value.toInstant();
    }

    /** 권한 그룹 한 줄이다. 설치할 때 만든 그룹은 등록자가 null이다. */
    public record Row(String id, String name, String description, boolean enabled, int accounts, Instant createdAt,
                      @JsonIgnore UUID creator, String createdBy, Instant updatedAt, @JsonIgnore UUID editor,
                      String updatedBy, long revision, String application, boolean builtIn) {
        private Row named(Map<UUID, String> names) {
            return new Row(id, name, description, enabled, accounts, createdAt, creator,
                    creator == null ? null : names.get(creator), updatedAt, editor,
                    editor == null ? null : names.get(editor), revision, application,builtIn);
        }
    }

    /**
     * 그룹 하나의 권한 현황이다.
     *
     * @param locked 항상 전체 권한이라 바꿀 수 없는 그룹인지
     * @param accounts 권한을 바꾸면 영향을 받는 계정 수
     */
    public record Grants(String group, String name, boolean enabled, boolean locked, List<String> keys,
                         List<String> denies, int accounts, String updatedBy, Instant updatedAt, long revision) {}

    /** 계정 등록 화면의 그룹 선택지다. */
    public record Option(String id, String name, boolean enabled, boolean assignable) {}

    /** 권한 키와 표시명은 분리한다. 탭 자체의 권한은 상위 메뉴 권한으로 합치지 않는다. */
    public record Action(String key, String title, String parent, String section) {}

    /** 비활성 메뉴도 기존 권한을 회수할 수 있게 포함한다. 목록 자체는 권한 그룹 조회 권한이 필요하다. */
    public List<Action> actions() {
        return db.sql("""
                SELECT a.action_code,m.display_name,COALESCE(g.display_name,p.display_name,m.display_name),
                       CASE WHEN g.menu_code IS NULL THEN '' ELSE p.display_name END
                  FROM admin_menu_action a JOIN admin_menu m ON m.menu_code=a.menu_code
                  LEFT JOIN admin_menu p ON p.menu_code=m.parent_code
                  LEFT JOIN admin_menu g ON g.menu_code=p.parent_code
                 ORDER BY COALESCE(g.sort_order,p.sort_order,m.sort_order),p.sort_order,m.sort_order,m.menu_code,a.action_code
                """).query((r,_) -> new Action(r.getString(1),r.getString(2),r.getString(3),r.getString(4))).list();
    }
}
