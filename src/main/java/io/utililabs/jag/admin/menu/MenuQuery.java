package io.utililabs.jag.admin.menu;

import io.utililabs.jag.shared.JdbcRows;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ManagementActor;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 메뉴 트리를 읽는다. 메뉴는 많아도 수백 개라 나누어 읽지 않는다. */
public final class MenuQuery {
    private final JdbcClient db;
    private final AdministratorDirectory directory;

    MenuQuery(JdbcClient db, AdministratorDirectory directory) {
        this.db = db;
        this.directory = directory;
    }

    MenuTree tree() {
        return new MenuTree(db.sql("SELECT menu_code, parent_code, display_name, sort_order, enabled, route_key,"
                + " created_by IS NOT NULL AS custom, revision,root_screen,protected_menu,audience,column_defaults::text AS defaults FROM admin_menu ORDER BY menu_code").query(MenuQuery::node).list());
    }

    private static MenuNode node(ResultSet r, int number) throws SQLException {
        return new MenuNode(r.getString("menu_code"), r.getString("parent_code"), r.getString("display_name"),
                r.getInt("sort_order"), r.getBoolean("enabled"), r.getString("route_key"), r.getBoolean("custom"),
                r.getLong("revision"),r.getBoolean("root_screen"),r.getBoolean("protected_menu"),r.getString("audience"),
                List.copyOf(java.util.Arrays.asList(tools.jackson.databind.json.JsonMapper.shared()
                        .readValue(r.getString("defaults"),String[].class))));
    }

    /** 메뉴 관리 화면이 쓰는 전체 트리와 버전이다. 숨긴 메뉴도 들어 있다. */
    public Snapshot snapshot() {
        return snapshot(tree());
    }

    Snapshot snapshot(MenuTree tree) {
        // 참조 집계는 관리 트리에만 제공한다. 개인 탐색 응답에는 다른 권한 그룹 정보를 포함하지 않는다.
        var marks = db.sql("""
                SELECT m.menu_code, m.created_at, m.created_by, m.updated_at, m.updated_by, count(DISTINCT p.role_id)
                  FROM admin_menu m LEFT JOIN admin_role_permission p ON p.menu_code = m.menu_code
                 GROUP BY m.menu_code
                """)
                .query((r, _) -> new Mark(r.getString(1), time(r, 2), r.getObject(3, UUID.class), time(r, 4),
                        r.getObject(5, UUID.class), r.getInt(6))).list().stream().collect(Collectors.toMap(element -> element.id(), Function.identity()));
        var names = directory.labels(marks.values().stream().flatMap(mark -> Stream.of(mark.creator(), mark.editor()))
                .filter(Objects::nonNull).collect(Collectors.<UUID>toSet()));
        return new Snapshot(tree.version(), tree.nodes().stream()
                .map(node -> item(node, tree.locked(node), marks.getOrDefault(node.id(), Mark.NONE), names)).toList());
    }

    private static Item item(MenuNode node, boolean locked, Mark mark, Map<UUID, String> names) {
        return new Item(node.id(), node.name(), node.group() ? "group" : "screen", node.parent(), node.order(), node.visible(),
                node.route(), node.audience(), node.root(), node.custom(), locked, mark.references(), node.revision(), mark.createdAt(),
                mark.creator() == null ? null : names.get(mark.creator()), mark.updatedAt(),
                mark.editor() == null ? null : names.get(mark.editor()),node.columnDefaults());
    }

    private static Instant time(ResultSet r, int column) throws SQLException {
        var value = JdbcRows.value(r, column, OffsetDateTime.class);
        return value == null ? null : value.toInstant();
    }

    /**
     * 로그인한 관리자가 볼 수 있는 탐색 메뉴다. 한 메뉴 안의 탭 중 하나라도 조회할 수 있으면 보이고, 비어 있는 그룹은 뺀다.
     * 꺼진 기능의 권한은 이미 빠져 있으므로 그 메뉴도 나오지 않는다.
     */
    public List<Item> navigation(ManagementActor actor) {
        var readable = new HashSet<>(db.sql("SELECT menu_code FROM admin_menu_action WHERE action_code = ANY(:keys)")
                .param("keys", actor.permissions().stream().filter(key -> key.endsWith(":view")).toArray(String[]::new))
                .query(String.class).list());
        var tree = tree();
        var shown = tree.visible().stream().filter(node -> node.group() || readable.contains(node.id())).toList();
        var used = new HashSet<String>();
        shown.stream().filter(node -> !node.group()).forEach(node -> {
            for (String parent = node.parent(); parent != null; parent = tree.find(parent).parent()) {
                used.add(parent);
            }
        });
        return shown.stream().filter(node -> !node.group() || used.contains(node.id()))
                .map(node -> item(node, tree.locked(node), Mark.NONE, Map.of())).toList();
    }

    private record Mark(String id, Instant createdAt, UUID creator, Instant updatedAt, UUID editor, int references) {
        private static final Mark NONE = new Mark(null, null, null, null, null, 0);
    }

    /** 전체 메뉴와 그 버전이다. 저장할 때 버전을 함께 보낸다. */
    public record Snapshot(long version, List<Item> nodes) {}

    /**
     * 화면에 보이는 메뉴 하나다.
     *
     * @param kind 업무 화면이면 screen, 탐색 그룹이면 group
     * @param user 관리자가 만든 메뉴인지
     * @param locked 이동·숨김·삭제를 막는 보호 메뉴인지
     */
    public record Item(String id, String name, String kind, String parent, int order, boolean visible, String route, String audience,
                       boolean root, boolean user, boolean locked, int references, long revision, Instant createdAt, String createdBy,
                       Instant updatedAt, String updatedBy,List<String> columnDefaults) {}
}
