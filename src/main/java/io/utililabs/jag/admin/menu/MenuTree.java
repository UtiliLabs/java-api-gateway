package io.utililabs.jag.admin.menu;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import io.utililabs.jag.shared.SafeFailure;

/**
 * 설치된 전체 메뉴 트리다. 명령을 적용한 새 트리를 만들고 제품이 지켜야 할 규칙을 모두 검사한다.
 * DB와 화면을 모르며 바뀌지 않는다. 같은 규칙으로 사전 검증과 저장을 처리한다.
 */
final class MenuTree {
    /** 숨기거나 옮기면 아무도 권한과 메뉴를 되돌릴 수 없게 되는 화면이다. */
    private static final Set<String> ESSENTIAL = Set.of("admin-accounts", "role-groups", "menu-management");
    /** 설치할 때 만든 최상위 중 쓰지 않으면 숨겨도 되는 화면이다. */
    private static final Set<String> OPTIONAL_TOP = Set.of("statistics");
    private static final int MAX_CHILDREN = 99;
    private final List<MenuNode> nodes;

    MenuTree(List<MenuNode> nodes) {
        this.nodes = List.copyOf(nodes);
    }

    List<MenuNode> nodes() {
        return nodes;
    }

    /** 누가 어떤 메뉴를 바꿔도 달라지는 값이다. 화면이 본 트리와 저장된 트리가 같은지 비교한다. 브라우저가 정확히 다루는 48비트다. */
    long version() {
        var text = new StringBuilder();
        nodes.stream().sorted(Comparator.comparing(MenuNode::id))
                .forEach(node -> text.append(node.id()).append(':').append(node.revision()).append('\n'));
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(text.toString().getBytes(StandardCharsets.UTF_8));
            return ByteBuffer.wrap(hash).getLong() >>> 16;
        } catch (NoSuchAlgorithmException missing) {
            throw new IllegalStateException("SHA-256을 사용할 수 없습니다.", missing);
        }
    }

    /** 이동·숨김·삭제를 막는 메뉴인지 판단한다. 필수 화면과 그 상위 그룹, 설치할 때 만든 최상위가 해당한다. */
    boolean locked(MenuNode node) {
        if (node.custom()) {
            return false;
        }
        if (node.root()) {
            return !OPTIONAL_TOP.contains(Objects.toString(node.route(), ""));
        }
        return ESSENTIAL.contains(Objects.toString(node.route(), ""))
                || nodes.stream().anyMatch(child -> node.id().equals(child.parent()) && !child.root() && locked(child));
    }

    /** 최상위부터 표시되는 메뉴만 화면 순서대로 늘어놓는다. 숨긴 그룹의 하위는 나오지 않는다. */
    List<MenuNode> visible() {
        var shown = new ArrayList<MenuNode>();
        walk(null, shown);
        return shown;
    }

    private void walk(String parent, List<MenuNode> shown) {
        nodes.stream().filter(node -> parent == null ? node.root() : parent.equals(node.parent()))
                .filter(MenuNode::visible).sorted(Comparator.comparingInt(MenuNode::order).thenComparing(MenuNode::id))
                .forEach(node -> {
                    shown.add(node);
                    if (node.group()) {
                        walk(node.id(), shown);
                    }
                });
    }

    /** 명령을 적용하고 전체 규칙을 다시 검사한다. 어긋나면 아무것도 바꾸지 않고 사유를 알린다. */
    Change apply(MenuCommand command) {
        var change = switch (command) {
            case MenuCommand.Create create -> create(create.fields());
            case MenuCommand.Edit edit -> edit(edit.id(), edit.fields());
            case MenuCommand.Show show -> show(show.id(), show.visible());
            case MenuCommand.Remove remove -> remove(remove.id());
        };
        change.tree().check();
        return change;
    }

    private Change create(MenuCommand.Fields fields) {
        group(fields.parent());
        String id = next(fields.parent(), null);
        var next = new ArrayList<>(nodes);
        next.add(new MenuNode(id, fields.parent(), fields.name(), fields.order(), fields.visible(), null, true, 1));
        return new Change(new MenuTree(next), id, Map.of());
    }

    private Change edit(String id, MenuCommand.Fields fields) {
        var old = find(id);
        if (old.root() && !old.custom()) {
            throw refused("설치할 때 만든 최상위 메뉴는 바꿀 수 없습니다.");
        }
        if (fields.parent() == null && !old.group()) {
            throw refused("업무 화면은 탐색 그룹 아래에 두세요.");
        }
        group(fields.parent());
        boolean moved = !Objects.equals(old.parent(), fields.parent());
        if (locked(old) && (moved || old.order() != fields.order() || old.visible() != fields.visible())) {
            throw refused("보호 메뉴는 이름만 바꿀 수 있습니다.");
        }
        var changed = old.with(fields.name(), fields.order(), fields.visible());
        if (!moved) {
            return new Change(replaced(Map.of(id, changed)), id, Map.of());
        }
        if (within(fields.parent(), id)) {
            throw refused("메뉴를 자기 하위로 옮길 수 없습니다.");
        }
        // 메뉴 ID가 위치를 나타내므로 옮긴 메뉴와 그 하위의 ID를 새 위치에 맞게 다시 정한다.
        String target = next(fields.parent(), id);
        var renamed = new LinkedHashMap<String, String>();
        rename(id, target, renamed);
        var replacements = new LinkedHashMap<String, MenuNode>();
        replacements.put(id, changed.moved(target, fields.parent()));
        nodes.stream().filter(node -> renamed.containsKey(node.id()) && !node.id().equals(id))
                .forEach(node -> replacements.put(node.id(), node.moved(renamed.get(node.id()), renamed.get(node.parent()))));
        return new Change(replaced(replacements), target, renamed);
    }

    private Change show(String id, boolean visible) {
        var old = find(id);
        if (locked(old) || old.root() && old.group()) {
            throw refused("보호 메뉴의 표시 상태는 바꿀 수 없습니다.");
        }
        return new Change(replaced(Map.of(id, old.with(old.name(), old.order(), visible))), id, Map.of());
    }

    private Change remove(String id) {
        var old = find(id);
        if (!old.custom() || !old.group() || nodes.stream().anyMatch(node -> id.equals(node.parent()))) {
            throw refused("직접 만든 그룹 중 하위 메뉴가 없는 그룹만 삭제할 수 있습니다.");
        }
        return new Change(new MenuTree(nodes.stream().filter(node -> !node.id().equals(id)).toList()), id, Map.of());
    }

    MenuNode find(String id) {
        return nodes.stream().filter(node -> node.id().equals(id)).findFirst().orElseThrow(SafeFailure::missing);
    }

    private void group(String id) {
        if (id != null && nodes.stream().noneMatch(node -> node.id().equals(id) && node.group())) {
            throw refused("상위 탐색 그룹을 선택하세요.");
        }
    }

    private boolean within(String id, String ancestor) {
        String current = id;
        for (int depth = 0; current != null && depth < nodes.size(); depth++) {
            if (current.equals(ancestor)) {
                return true;
            }
            current = find(current).parent();
        }
        return false;
    }

    private void rename(String id, String target, Map<String, String> renamed) {
        renamed.put(id, target);
        nodes.stream().filter(node -> id.equals(node.parent()))
                .forEach(child -> rename(child.id(), target + child.id().substring(id.length()), renamed));
    }

    private MenuTree replaced(Map<String, MenuNode> replacements) {
        return new MenuTree(nodes.stream().map(node -> replacements.getOrDefault(node.id(), node)).toList());
    }

    /** 같은 상위 안에서 가장 큰 번호 다음을 쓴다. 옮기는 메뉴 자신은 세지 않는다. */
    private String next(String parent, String moving) {
        String prefix = parent == null ? "M" : parent + "-";
        int last = nodes.stream().filter(node -> Objects.equals(node.parent(), parent) && !node.id().equals(moving))
                .map(MenuNode::id).filter(id -> id.startsWith(prefix)).map(id -> id.substring(prefix.length()))
                .filter(number -> number.matches("[0-9]{2}")).mapToInt(Integer::parseInt).max().orElse(0);
        if (last >= MAX_CHILDREN) {
            throw refused("같은 상위 메뉴에는 " + MAX_CHILDREN + "개까지 둘 수 있습니다.");
        }
        return prefix + "%02d".formatted(last + 1);
    }

    /** 단계 수·이름·순서 중복과 필수 화면 표시를 확인한다. */
    private void check() {
        var names = new HashSet<String>();
        var orders = new HashSet<String>();
        for (MenuNode node : nodes) {
            if (!node.unplaced() && depth(node) > (node.group() ? 2 : 3)) {
                throw refused("탐색 그룹은 2단계, 업무 화면은 3단계까지만 둘 수 있습니다.");
            }
            if (!names.add(node.parent() + "\n" + node.name())) {
                throw refused("같은 상위 메뉴에 같은 이름이 있습니다.");
            }
            if (!orders.add(node.parent() + "\n" + node.order())) {
                throw refused("같은 상위 메뉴에 같은 표시 순서가 있습니다.");
            }
        }
        var shown = new HashSet<>(visible());
        if (nodes.stream().anyMatch(node -> locked(node) && !shown.contains(node))) {
            throw refused("보호 메뉴와 상위 그룹은 항상 표시해야 합니다.");
        }
    }

    private int depth(MenuNode node) {
        int depth = 1;
        for (var current = node; current.parent() != null; current = find(current.parent())) {
            depth++;
        }
        return depth;
    }

    private static SafeFailure refused(String message) {
        return SafeFailure.rejected("MENU.RULE", message);
    }

    /**
     * 명령을 적용한 결과다.
     *
     * @param target 바뀐 메뉴의 새 ID. 삭제했으면 지운 메뉴의 ID다
     * @param renamed 위치가 바뀌어 ID가 달라진 메뉴. 상위가 하위보다 먼저 나온다
     */
    record Change(MenuTree tree, String target, Map<String, String> renamed) {}
}
