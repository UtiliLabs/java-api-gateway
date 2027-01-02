package io.utililabs.jag.shared;

/** 같은 메뉴에서 대상별로 다를 수 있는 권한이다. 표시용 판정과 서버의 변경 직전 판정을 분리한다. */
public record ObjectActions(ObjectAccess view, ObjectAccess edit, ObjectAccess status) {
    /** 계정과 그룹에 부여된 범위의 교집합을 요청 시점에 고정한다. */
    public static ObjectActions of(ManagementActor actor, String menu) {
        return new ObjectActions(actor.scope(menu + ":view"), actor.scope(menu + ":edit"), actor.scope(menu + ":status"));
    }

    /** 새 대상의 ID는 아직 없으므로 전체 조회·수정이 필요하다. */
    public boolean create() {
        return view.allows(null) && edit.allows(null);
    }
}
