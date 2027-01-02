package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 한 관리 조회 트랜잭션의 행위별 정책이다. 행마다 SQL을 호출하거나 다른 요청에 재사용하지 않는다. */
public final class ApprovalScopeRules {
    private static final ActionApproval CLOSED = new ActionApproval(true,false);
    private final ManagementActor actor;
    private final Map<String,ActionApproval> global = new HashMap<>();
    private final Map<Key,ActionApproval> scoped = new HashMap<>();

    private record Key(String action,String object) {}

    /** 현재 계정에 연결된 결재 규칙만 한 번 읽는다. 대상이 다른 두 범위의 조합은 원천 SQL에서 제외한다. */
    public ApprovalScopeRules(JdbcClient db,ManagementActor actor) {
        this.actor = actor;
        db.sql(ActionApproval.RULES).param("user",actor.userId()).param("env",actor.environment())
                .query(rows -> {
                    while (rows.next()) {
                        String action = rows.getString("action_code");
                        String id = rows.getString("scope_id");
                        if (id == null) id = rows.getString("scope_ref");
                        var rule = new ActionApproval(rows.getBoolean("required"),rows.getBoolean("instant"));
                        if (id == null) global.merge(action,rule,ApprovalScopeRules::merge);
                        else scoped.merge(new Key(action,id.toLowerCase(java.util.Locale.ROOT)),rule,ApprovalScopeRules::merge);
                    }
                    return true;
                });
    }

    // 필수 그룹이 하나라도 있으면 필수다. 그중 한 그룹이라도 즉시 승인을 금지하면 허용하지 않는다.
    private static ActionApproval merge(ActionApproval left,ActionApproval right) {
        return ActionApproval.combine(left,right,true,true);
    }

    /** 기존 객체의 전역·개별 허용을 합산하고 명시 거부와 해당 객체의 승인 권한을 반영한다. */
    public ActionApproval resolve(String action,UUID object) {
        if (!actor.scope(action).allows(object)) return CLOSED;
        var policy = global.get(action);
        // 신규 등록은 아직 객체가 없으므로 전체 권한 규칙만 적용한다.
        var local = object==null ? null : scoped.get(new Key(action,object.toString()));
        if (local != null) policy = policy == null ? local : merge(policy,local);
        if (policy == null) return CLOSED;
        String approve = action.substring(0,action.indexOf(':')) + ":approve";
        return new ActionApproval(policy.required(),policy.instant() && actor.scope(approve).allows(object));
    }
}
