package io.utililabs.jag.admin.menu;

import java.util.Objects;

/**
 * 메뉴 하나의 위치와 표시 상태다. 화면은 route로 구별하고 route가 없으면 다른 메뉴를 묶는 탐색 그룹이다.
 *
 * @param id 위치를 나타내는 메뉴 ID({@code M01-02-03}). 옮기면 바뀌므로 권한이나 화면 식별에 쓰지 않는다
 * @param parent 상위 그룹의 메뉴 ID. 최상위이거나 아직 배치하지 않은 화면이면 null이다
 * @param custom 관리자가 만든 메뉴인지. 설치할 때 만든 메뉴는 false다
 */
record MenuNode(String id, String parent, String name, int order, boolean visible, String route, boolean custom,
                long revision, boolean rootScreen, boolean protectedMenu, String audience, java.util.List<String> columnDefaults) {
    MenuNode(String id,String parent,String name,int order,boolean visible,String route,boolean custom,
             long revision,boolean rootScreen,boolean protectedMenu,String audience) {
        this(id,parent,name,order,visible,route,custom,revision,rootScreen,protectedMenu,audience,java.util.List.of());
    }

    MenuNode columns(java.util.List<String> defaults) {
        return new MenuNode(id,parent,name,order,visible,route,custom,revision,rootScreen,protectedMenu,audience,defaults);
    }
    boolean group() {
        return route == null;
    }

    boolean root() {
        return parent == null && (group() || rootScreen);
    }

    /** 상위 그룹을 정하지 않아 탐색 메뉴에 나오지 않는 화면이다. */
    boolean unplaced() {
        return parent == null && !root();
    }

    MenuNode moved(String newId, String newParent) {
        return new MenuNode(newId, newParent, name, order, visible, route, custom, revision, rootScreen, protectedMenu, audience, columnDefaults);
    }

    MenuNode with(String newName, int newOrder, boolean shown) {
        return new MenuNode(id, parent, newName, newOrder, shown, route, custom, revision, rootScreen, protectedMenu, audience, columnDefaults);
    }

    boolean sameContent(MenuNode other) {
        return Objects.equals(parent, other.parent) && name.equals(other.name) && order == other.order
                && visible == other.visible && columnDefaults.equals(other.columnDefaults);
    }
}
