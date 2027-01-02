package io.utililabs.jag.shared;

/** 같은 메뉴에서 대상별로 다를 수 있는 권한이다. 표시용 판정과 서버의 변경 직전 판정을 분리한다. */
public record ObjectActions(ObjectAccess view, ObjectAccess edit, ObjectAccess status) {
    /** 계정과 그룹에 부여된 범위의 교집합을 요청 시점에 고정한다. */
    public static ObjectActions of(ManagementActor actor, String menu) {
        return new ObjectActions(actor.scope(menu + ":view"), actor.scope(menu + ":edit"), actor.scope(menu + ":status"));
    }

    /** 파일에는 조회와 내려받기, 요청한 추가 행위를 모두 허용한 대상만 포함한다. */
    public static ObjectActions download(ManagementActor actor, String menu, boolean editable, boolean sensitive) {
        // 대상별 위임도 허용하되 전체 권한으로 승격하지 않는다. 빈 교집합은 아래에서 거절한다.
        var actions = of(actor, menu);
        var allowed = actions.view.intersect(actor.scope(menu + ":export"));
        if (editable) allowed = allowed.intersect(actions.edit);
        if (sensitive) {
            allowed = allowed.intersect(actor.scope(menu + ":sensitive"));
        }
        if (!allowed.present()) throw SafeFailure.forbidden();
        return new ObjectActions(allowed, actions.edit, actions.status);
    }

    /** 새 대상의 ID는 아직 없으므로 전체 조회·수정이 필요하다. */
    public boolean create() {
        return view.allows(null) && edit.allows(null);
    }
}
