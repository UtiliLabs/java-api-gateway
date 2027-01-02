package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.List;
import java.util.function.Function;
import java.util.function.Predicate;
import org.springframework.jdbc.core.RowCallbackHandler;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 현재 요청의 권한과 같은 환경·그룹·대상에서 결재를 판정한다. 관리 요청에만 사용한다. */
public record ActionApproval(boolean required, boolean instant) {
    /** 설치한 메뉴 중 설정 변경 결재를 지원하는 메뉴다. 기본값이나 그룹명을 경로 분기에 사용하지 않는다. */
    public static Set<String> menus(JdbcClient db) {
        return Set.copyOf(db.sql("""
                SELECT split_part(action_code,':',1) FROM admin_menu_action
                 WHERE approval_required IS NOT NULL AND split_part(action_code,':',2)='edit'
                """).query(String.class).list());
    }

    /** 운영본과의 차이로 결재할 행위를 정한다. 내용·상태 동시 변경은 필수인 정책을 모두 만족해야 한다. */
    public static ActionApproval combine(ActionApproval edit, ActionApproval status, boolean stateChanged,
                                         boolean contentChanged) {
        if (!stateChanged) return edit;
        if (!contentChanged || !edit.required()) return status;
        if (!status.required()) return edit;
        return new ActionApproval(true,edit.instant() && status.instant());
    }

    /** 요청자가 제출한 행위명을 신뢰하지 않고 동일 객체의 운영본과 불변 후보를 대조한다. */
    public static ActionApproval candidate(JdbcClient db, CandidateAuthority.Candidate item, boolean separateStatus,
                                            Function<String,ActionApproval> rules) {
        return candidate(db,item.menu(),item.object(),item.version(),separateStatus,rules);
    }

    /** 신청서 없는 적용 대기도 운영본과 같은 버전을 기준으로 실제 변경 행위를 판정한다. */
    public static ActionApproval candidate(JdbcClient db,String menu,UUID object,UUID version,boolean separateStatus,
                                           Function<String,ActionApproval> rules) {
        var edit = rules.apply(menu+":edit");
        if (!separateStatus) return edit;
        var difference=db.sql(DIFFERENCE+" WHERE v.version_id=:version AND o.object_id=:object")
                .param("version",version).param("object",object)
                .query((r,_) -> new Difference(r.getBoolean(1),r.getBoolean(2))).single();
        return difference.policy(menu,edit,rules);
    }

    // 운영본이 없는 첫 등록은 상태 전환이 아니다. 보호값만 교체해도 내용 변경에 포함한다.
    private static final String DIFFERENCE="""
            SELECT b.version_id IS NOT NULL AND (v.document->'enabled') IS DISTINCT FROM (b.document->'enabled'),
                   (v.document - 'enabled') IS DISTINCT FROM (b.document - 'enabled')
                       OR v.secret_cipher IS DISTINCT FROM b.secret_cipher,
                   v.version_id,o.object_id
              FROM config_version v JOIN config_object o ON o.object_id=v.object_id
              LEFT JOIN config_version b ON b.version_id=o.current_version_id AND b.object_id=o.object_id
            """;

    private record Difference(boolean state, boolean content) {
        ActionApproval policy(String menu,ActionApproval edit,Function<String,ActionApproval> rules) {
            if (!state) return edit;
            return combine(edit,rules.apply(menu+":status"),true,content);
        }
    }

    /** 한 신청 판단 안에서만 결재 권한과 운영본 차이를 일괄 조회한다. 결정과 적용은 현재 권한으로 다시 읽는다. */
    public static Map<UUID,ActionApproval> candidates(JdbcClient db,ManagementActor actor,
            List<CandidateAuthority.Candidate> members,Set<String> menus,
            Predicate<String> separateStatus) {
        if (members.isEmpty() || members.size()>ConfigurationBatch.MAX_OBJECTS)
            throw SafeFailure.conflict();
        var scope=new ApprovalScopeRules(db,actor);
        var selected=new HashMap<UUID,CandidateAuthority.Candidate>();
        var result=new HashMap<UUID,ActionApproval>();
        for (var item:members) {
            if (!menus.contains(item.menu())) continue;
            if (separateStatus.test(item.menu())) {
                if (selected.put(item.version(),item)!=null) throw SafeFailure.conflict();
            } else {
                result.put(item.version(),scope.resolve(item.menu()+":edit",item.object()));
            }
        }
        if (!selected.isEmpty()) {
            db.sql(DIFFERENCE+" WHERE o.environment=:env AND v.version_id IN (:versions)")
                    .param("env",actor.environment()).param("versions",List.copyOf(selected.keySet()))
                    .query((RowCallbackHandler) row->{
                        var item=selected.remove(row.getObject(3,UUID.class));
                        if (item==null || !item.object().equals(row.getObject(4,UUID.class)))
                            throw SafeFailure.conflict();
                        var diff=new Difference(row.getBoolean(1),row.getBoolean(2));
                        var edit=scope.resolve(item.menu()+":edit",item.object());
                        result.put(item.version(),diff.policy(item.menu(),edit,key->scope.resolve(key,item.object())));
                    });
            if (!selected.isEmpty()) throw SafeFailure.conflict();
        }
        return Map.copyOf(result);
    }

    /** 허용 그룹 중 하나라도 필수면 결재를 유지한다. 정책이 없으면 결재 생략과 즉시 승인을 모두 막는다. */
    public static ActionApproval resolve(JdbcClient db, ManagementActor actor, String action, UUID object) {
        if (!actor.scope(action).allows(object)) return new ActionApproval(true,false);
        var approve = action.substring(0,action.indexOf(':')) + ":approve";
        return resolve(db,actor.environment(),actor.userId(),action,object,actor.scope(approve).allows(object));
    }

    // 단건과 목록이 같은 환경·유효 기간·그룹 재정의를 사용한다. 거부는 실효 권한으로 별도 검사한다.
    static final String RULES = """
                    SELECT a.action_code,u.scope_id,g.scope_ref,COALESCE(p.required,a.approval_required) AS required,
                           COALESCE(p.allow_instant,a.instant_allowed) AS instant
                      FROM admin_user_role u JOIN admin_role r ON r.role_id=u.role_id
                      JOIN admin_role_permission g ON g.role_id=r.role_id AND g.effect='ALLOW'
                      JOIN admin_menu_action a ON a.menu_code=g.menu_code AND a.action_code=g.action_code
                      LEFT JOIN admin_approval_policy p ON p.role_id=g.role_id AND p.menu_code=g.menu_code
                           AND p.action_code=g.action_code
                     WHERE u.user_id=:user AND r.environment=:env AND r.enabled AND r.state='ACTIVE'
                       AND u.valid_from<=CURRENT_TIMESTAMP AND (u.valid_to IS NULL OR u.valid_to>CURRENT_TIMESTAMP)
                       AND a.approval_required IS NOT NULL
                       AND ((u.scope_type='OBJECT' AND u.scope_id IS NOT NULL) OR (u.scope_type='ALL' AND u.scope_id IS NULL))
                       AND ((g.scope_kind='OBJECT' AND g.scope_ref IS NOT NULL) OR (g.scope_kind='ALL' AND g.scope_ref IS NULL))
                       AND (u.scope_id IS NULL OR g.scope_ref IS NULL OR CAST(u.scope_id AS text)=lower(g.scope_ref))
                    """;

    /** 원 신청자의 실효 권한을 확인한 뒤 적용 시점의 결재 규칙만 다시 읽는다. 세션을 대리 발급하지 않는다. */
    public static ActionApproval resolve(JdbcClient db, String environment, UUID user, String action,
                                         UUID object, boolean approver) {
        return db.sql("WITH rules AS (" + RULES + """
                       AND (u.scope_id IS NULL OR u.scope_id=CAST(:object AS uuid))
                       AND (g.scope_ref IS NULL OR lower(g.scope_ref)=CAST(:object AS text))
                       AND a.action_code=:action
                )
                SELECT COALESCE(bool_or(required),true),
                       COALESCE(bool_and(instant) FILTER (WHERE required),false) FROM rules
                """).param("env",environment).param("user",user)
                .param("action",action).param("object",object,java.sql.Types.OTHER)
                .query((r,_) -> new ActionApproval(r.getBoolean(1),
                        r.getBoolean(2) && approver)).single();
    }
}
