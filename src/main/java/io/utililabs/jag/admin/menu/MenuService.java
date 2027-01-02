package io.utililabs.jag.admin.menu;

import java.sql.Types;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.RowRevision;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 메뉴 트리를 바꾼다. 화면이 본 트리와 저장된 트리의 버전이 다르면 덮어쓰지 않는다.
 * 메뉴 ID가 바뀌어도 권한은 DB의 연쇄 갱신으로 따라가므로 그룹의 권한은 그대로 유지된다.
 */
public final class MenuService {
    private static final String MENU = "menu-management";
    private static final String EDIT = "menu-management:edit";
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final MenuQuery menus;
    private final AdministrationAudit audit;

    MenuService(ManagementGuard guard, JdbcClient db, MenuQuery menus, AdministrationAudit audit) {
        this.guard = guard;
        this.db = db;
        this.menus = menus;
        this.audit = audit;
    }

    /** 저장하지 않고 명령을 적용한 결과를 돌려준다. 규칙에 어긋나면 저장할 때와 같은 사유로 거절한다. */
    public MenuQuery.Snapshot preview(long version, MenuCommand command) {
        return guard.read(EDIT, _ -> {
            var tree = menus.tree();
            RowRevision.require(tree.version(), version);
            return menus.snapshot(tree.apply(command).tree());
        });
    }

    /** 명령을 저장하고 바뀐 메뉴의 ID를 돌려준다. 위치가 바뀌면 ID도 바뀐다. */
    public String apply(long version, MenuCommand command) {
        return guard.change(EDIT, actor -> {
            // 메뉴 변경은 공통 경계가 한 번에 하나씩 처리하므로 읽은 뒤 바뀌지 않는다.
            var tree = menus.tree();
            RowRevision.require(tree.version(), version);
            var change = tree.apply(command);
            var before = tree.nodes().stream().collect(Collectors.toMap(element -> element.id(), Function.identity()));
            var after = change.tree().nodes().stream().collect(Collectors.toMap(element -> element.id(), Function.identity()));
            String origin = switch (command) {
                case MenuCommand.Create _ -> null;
                case MenuCommand.Edit edit -> edit.id();
                case MenuCommand.Columns columns -> columns.id();
                case MenuCommand.Show show -> show.id();
                case MenuCommand.Remove remove -> remove.id();
            };
            var old = origin == null ? null : before.get(origin);
            var next = after.get(change.target());
            if (old == null) {
                insert(next, actor.userId());
            } else if (next == null) {
                db.sql("DELETE FROM admin_menu WHERE menu_code = :id").param("id", origin).update();
            } else {
                update(old, next, actor.userId());
                // 상위의 새 ID는 하위 행의 상위 참조에 이미 반영되었다. 하위 자신의 ID만 바꾼다.
                change.renamed().forEach((from, to) -> {
                    if (!from.equals(origin)) {
                        db.sql("UPDATE admin_menu SET menu_code = :to WHERE menu_code = :from")
                                .param("to", to).param("from", from).update();
                    }
                });
            }
            audit.record(actor, entry(origin, old, next, change.target()));
            return change.target();
        });
    }

    private void insert(MenuNode node, UUID actor) {
        db.sql("""
                INSERT INTO admin_menu (menu_code, parent_code, display_name, sort_order, enabled, revision, created_by)
                VALUES (:id, :parent, :name, :order, :visible, 1, :actor)
                """).param("id", node.id()).param("parent", node.parent(), Types.VARCHAR).param("name", node.name())
                .param("order", node.order()).param("visible", node.visible()).param("actor", actor).update();
    }

    private void update(MenuNode old, MenuNode next, UUID actor) {
        if (old.id().equals(next.id()) && old.sameContent(next)) {
            return;
        }
        db.sql("UPDATE admin_menu SET menu_code = :id, parent_code = :parent, display_name = :name, sort_order = :order,"
                        + " column_defaults=CAST(:defaults AS jsonb), enabled = :visible, revision = revision + 1, updated_by = :actor, updated_at = " + RowRevision.TOUCHED
                        + " WHERE menu_code = :old")
                .param("id", next.id()).param("parent", next.parent(), Types.VARCHAR).param("name", next.name())
                .param("order", next.order()).param("visible", next.visible()).param("actor", actor)
                .param("defaults",tools.jackson.databind.json.JsonMapper.shared().writeValueAsString(next.columnDefaults()))
                .param("old", old.id()).update();
    }

    private static AuditEntry entry(String origin, MenuNode old, MenuNode next, String target) {
        if (next == null) {
            return AuditEntry.of(AuditAction.DELETE, MENU, null, origin).summary("탐색 그룹 삭제").change("name", old.name(), null);
        }
        return AuditEntry.of(AuditAction.SAVE, MENU, null, target).summary(old == null ? "탐색 그룹 등록" : "메뉴 수정")
                .change("id", origin, target).change("name", old == null ? null : old.name(), next.name())
                .change("parent", old == null ? null : old.parent(), next.parent())
                .change("order", old == null ? null : old.order(), next.order())
                .change("visible", old == null ? null : old.visible(), next.visible())
                .change("columnDefaults",old==null?null:String.join(", ",old.columnDefaults()),String.join(", ",next.columnDefaults()));
    }
}
