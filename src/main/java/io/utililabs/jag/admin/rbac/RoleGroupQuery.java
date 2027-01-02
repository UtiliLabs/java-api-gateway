package io.utililabs.jag.admin.rbac;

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
public final class RoleGroupQuery {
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
    private static final String COLUMNS = "r.role_id, r.role_code, r.name, r.description, r.enabled, " + ACCOUNTS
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
        var page = LIST.read(request).and("r.environment = :env", "env", environment).and("r.state = 'ACTIVE'")
                .administrator("createdBy", "r.created_by", "r.created_at", directory)
                .administrator("updatedBy", "r.updated_by", "r.updated_at", directory)
                .page(db, DETAILS, "admin_role r", RoleGroupQuery::row);
        var names = names(page.items());
        return page.map(row -> row.named(names));
    }

    /** 그룹 하나의 기본 정보를 읽는다. */
    public Row find(String id) {
        var row = db.sql("SELECT " + DETAILS + " FROM admin_role r WHERE r.environment = :env AND r.role_code = :id"
                        + " AND r.state = 'ACTIVE'")
                .param("env", environment).param("id", id).query(RoleGroupQuery::row).optional()
                .orElseThrow(SafeFailure::missing);
        return row.named(names(List.of(row)));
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
        var names = names(rows.stream().map(Map.Entry::getKey).toList());
        return rows.stream().map(entry -> {
            var row = entry.getKey().named(names);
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
        return Arrays.stream((Object[]) r.getArray(column).getArray()).map(Object::toString).toList();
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
                .query((row, n) -> new Option(row.getString("role_code"), row.getString("name"),
                        row.getBoolean("enabled"), row.getBoolean("assignable"))).list();
    }

    private Map<UUID, String> names(List<Row> rows) {
        return directory.labels(rows.stream().flatMap(row -> Stream.of(row.creator(), row.editor()))
                .filter(Objects::nonNull).collect(Collectors.toSet()));
    }

    private static Row row(ResultSet r, int number) throws SQLException {
        return new Row(r.getString("role_code"), r.getString("name"), r.getString("description"), r.getBoolean("enabled"),
                r.getInt("accounts"), time(r, "created_at"), r.getObject("created_by", UUID.class), null,
                time(r, "updated_at"), r.getObject("updated_by", UUID.class), null, r.getLong("revision"), r.getString("application"));
    }

    private static Instant time(ResultSet r, String column) throws SQLException {
        var value = r.getObject(column, OffsetDateTime.class);
        return value == null ? null : value.toInstant();
    }

    /** 권한 그룹 한 줄이다. 설치할 때 만든 그룹은 등록자가 null이다. */
    public record Row(String id, String name, String description, boolean enabled, int accounts, Instant createdAt,
                      @JsonIgnore UUID creator, String createdBy, Instant updatedAt, @JsonIgnore UUID editor,
                      String updatedBy, long revision, String application) {
        private Row named(Map<UUID, String> names) {
            return new Row(id, name, description, enabled, accounts, createdAt, creator,
                    creator == null ? null : names.get(creator), updatedAt, editor,
                    editor == null ? null : names.get(editor), revision, application);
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
}
