package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 그룹의 결재 설정만 변경한다. 행위 권한을 추가하거나 대기 중 신청을 승인하지 않는다. */
public final class GroupApprovalPolicies {
    private final JdbcClient db;

    GroupApprovalPolicies(JdbcClient db) {
        this.db = db;
    }

    /** 기본값과 재정의 여부를 함께 반환해 기본 복귀의 영향을 확인하게 한다. */
    public record Rule(String action, boolean required, boolean instant, boolean inherited,
                       boolean defaultRequired, boolean defaultInstant, boolean editable) {}

    /** 변경한 한 행의 감사 근거다. */
    record Update(Rule before, Rule after, String reason) {}

    List<Rule> list(ManagementActor actor, String code, boolean editable) {
        return db.sql("""
                SELECT a.action_code, COALESCE(p.required,a.approval_required),
                       COALESCE(p.allow_instant,a.instant_allowed), p.role_id IS NULL,
                       a.approval_required, a.instant_allowed
                  FROM admin_role r
                  JOIN admin_role_permission g ON g.role_id=r.role_id AND g.effect='ALLOW'
                  JOIN admin_menu_action a USING(menu_code,action_code)
                  LEFT JOIN admin_approval_policy p ON p.role_id=r.role_id AND p.menu_code=a.menu_code
                       AND p.action_code=a.action_code
                 WHERE r.environment=:env AND r.role_code=:code AND r.state='ACTIVE'
                   AND a.approval_required IS NOT NULL
                 GROUP BY a.menu_code,a.action_code,p.role_id,p.required,p.allow_instant
                 ORDER BY a.action_code
                """).param("env",actor.environment()).param("code",code)
                .query((r,_) -> new Rule(r.getString(1),r.getBoolean(2),r.getBoolean(3),
                        r.getBoolean(4),r.getBoolean(5),r.getBoolean(6), editable && mayChange(actor,r.getString(1)))).list();
    }

    private static boolean mayChange(ManagementActor actor, String action) {
        int separator = action.indexOf(':');
        return separator > 0 && actor.can(action) && actor.can(action.substring(0, separator)+":approve");
    }

    /** 복사한 권한에 연결된 명시적 설정만 새 그룹에 저장한다. 전체 복사 트랜잭션 안에서 호출한다. */
    int copy(ManagementActor actor, UUID source, UUID target) {
        var rules = db.sql("""
                SELECT p.action_code,p.required,p.allow_instant
                  FROM admin_approval_policy p
                 WHERE p.role_id=:source
                   AND EXISTS (SELECT 1 FROM admin_role_permission g
                                WHERE g.role_id=:target AND g.effect='ALLOW'
                                  AND g.menu_code=p.menu_code AND g.action_code=p.action_code)
                 ORDER BY p.action_code
                """).param("source",source).param("target",target)
                .query((r,_) -> new CopyRule(r.getString(1),r.getBoolean(2),r.getBoolean(3))).list();
        for (var rule : rules) {
            if (!mayChange(actor,rule.action())) {
                throw SafeFailure.forbidden("ROLE.GRANT_BEYOND","원본 그룹의 결재 설정을 함께 복사할 권한이 없습니다.");
            }
            if (rule.required()) {
                ensureApprover(actor,target,rule.action(),rule.instant());
            }
        }
        if (rules.isEmpty()) return 0;
        int rows = db.sql("""
                INSERT INTO admin_approval_policy(role_id,menu_code,action_code,required,allow_instant)
                SELECT :target,menu_code,action_code,required,allow_instant FROM admin_approval_policy
                 WHERE role_id=:source AND action_code IN (:actions)
                """).param("source",source).param("target",target)
                .param("actions",rules.stream().map(rule -> rule.action()).toList()).update();
        if (rows!=rules.size()) throw SafeFailure.conflict();
        return rows;
    }

    private record CopyRule(String action,boolean required,boolean instant) {}

    Update change(ManagementActor actor, UUID id, String code, Map<String,Object> body) {
        var input = InputDocument.of(body);
        var action = input.text("action",128);
        var reset = input.flag("inherited");
        var required = input.flag("required");
        var instant = input.flag("instant");
        var reason = input.text("reason",500);
        if (reason.length()<2) input.reject("reason","변경 사유를 입력하세요.");
        if (!required && instant) input.reject("instant","승인 생략 시 즉시 승인을 사용할 수 없습니다.");
        input.finish();
        var before = find(actor,code,action);
        if (!before.editable()) throw SafeFailure.forbidden();
        if (reset) {
            required = before.defaultRequired();
            instant = before.defaultInstant();
        }
        if (required == before.required() && instant == before.instant() && reset == before.inherited())
            throw SafeFailure.rejected("ROLE.UNCHANGED","바뀐 정책이 없습니다.");
        if (required) ensureApprover(actor,id,action,instant);
        if (reset) {
            db.sql("DELETE FROM admin_approval_policy WHERE role_id=:id AND action_code=:action")
                    .param("id",id).param("action",action).update();
        } else {
            int count = db.sql("""
                    INSERT INTO admin_approval_policy(role_id, menu_code, action_code, required, allow_instant)
                    SELECT :id,menu_code,action_code,:required,:instant FROM admin_menu_action
                     WHERE action_code=:action AND approval_required IS NOT NULL
                    ON CONFLICT(role_id,menu_code,action_code) DO UPDATE
                       SET required=excluded.required, allow_instant=excluded.allow_instant
                    """).param("id",id).param("action",action).param("required",required)
                    .param("instant",instant).update();
            if (count!=1) throw SafeFailure.conflict();
        }
        return new Update(before, find(actor,code,action), reason);
    }

    // 대상 그룹 구성원이 유일한 승인자인 경우 본인 신청이 영구 대기할 수 있다.
    private void ensureApprover(ManagementActor actor,UUID role,String action,boolean instant) {
        var menu=action.substring(0,action.indexOf(':'));
        boolean available = db.sql("""
                WITH grants AS (
                    SELECT u.user_id, p.action_code,
                           bool_and(p.effect='ALLOW') AND bool_or(p.scope_kind='ALL' AND p.scope_ref IS NULL
                             AND u.scope_type='ALL' AND u.scope_id IS NULL) AS permitted
                      FROM admin_user_role u JOIN admin_user a ON a.user_id=u.user_id
                      JOIN admin_role r ON r.role_id=u.role_id
                      JOIN admin_role_permission p ON p.role_id=r.role_id
                     WHERE r.environment=:env AND r.enabled AND r.state='ACTIVE' AND a.enabled AND a.state='ACTIVE'
                       AND (a.locked_until IS NULL OR a.locked_until<=CURRENT_TIMESTAMP)
                       AND u.valid_from<=CURRENT_TIMESTAMP AND (u.valid_to IS NULL OR u.valid_to>CURRENT_TIMESTAMP)
                       AND p.action_code IN (:approve,:view,'approvals:view')
                     GROUP BY u.user_id,p.action_code
                ), eligible AS (
                    SELECT user_id,bool_or(action_code='approvals:view') AS inbox
                      FROM grants WHERE permitted GROUP BY user_id
                    HAVING bool_or(action_code=:approve) AND bool_or(action_code=:view)
                ), members AS (
                    SELECT DISTINCT member.user_id FROM admin_user_role member
                     WHERE member.role_id=:role AND member.valid_from<=CURRENT_TIMESTAMP
                       AND (member.valid_to IS NULL OR member.valid_to>CURRENT_TIMESTAMP)
                )
                SELECT (EXISTS (SELECT 1 FROM eligible WHERE inbox)
                        OR (:instant AND EXISTS (SELECT 1 FROM members)))
                   AND NOT EXISTS (
                       SELECT 1 FROM members m WHERE NOT EXISTS (
                           SELECT 1 FROM eligible e
                            WHERE (e.user_id<>m.user_id AND e.inbox)
                               OR (e.user_id=m.user_id AND :instant AND NOT EXISTS (
                                   SELECT 1 FROM admin_user_role other
                                     JOIN admin_role r ON r.role_id=other.role_id
                                     JOIN admin_role_permission g ON g.role_id=r.role_id AND g.effect='ALLOW'
                                     JOIN admin_menu_action a USING(menu_code,action_code)
                                     LEFT JOIN admin_approval_policy p ON p.role_id=r.role_id
                                          AND p.menu_code=a.menu_code AND p.action_code=a.action_code
                                    WHERE other.user_id=m.user_id AND r.role_id<>:role AND r.environment=:env
                                      AND r.enabled AND r.state='ACTIVE' AND a.action_code=:action
                                      AND other.valid_from<=CURRENT_TIMESTAMP
                                      AND (other.valid_to IS NULL OR other.valid_to>CURRENT_TIMESTAMP)
                                      AND (other.scope_id IS NULL OR g.scope_ref IS NULL
                                           OR CAST(other.scope_id AS text)=lower(g.scope_ref))
                                      AND COALESCE(p.required,a.approval_required)
                                      AND NOT COALESCE(p.allow_instant,a.instant_allowed)))))
                """).param("env",actor.environment()).param("approve",menu+":approve")
                .param("action",action).param("view",menu+":view").param("role",role).param("instant",instant).query(Boolean.class).single();
        if (!available) throw SafeFailure.invalid("instant","승인 경로가 없습니다. 대상 조회·승인 권한과 다른 승인자의 승인 관리 조회 권한을 확인하세요.");
    }

    private Rule find(ManagementActor actor, String code, String action) {
        return list(actor,code,true).stream().filter(rule -> rule.action().equals(action))
                .findFirst().orElseThrow(SafeFailure::forbidden);
    }
}
