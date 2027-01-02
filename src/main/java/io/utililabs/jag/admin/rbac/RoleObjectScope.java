package io.utililabs.jag.admin.rbac;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import io.utililabs.jag.shared.ListQuery;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 등록된 설정과 그 UUID에 부여한 권한을 연결한다. 전체 권한과 대상별 예외를 한 행으로 합치지 않는다. */
public final class RoleObjectScope {
    private static final String SOURCE = """
            WITH targets AS (
                SELECT o.object_id, o.object_code, o.environment,
                       CASE o.object_type WHEN 'COMMON_CODE' THEN 'common-codes'
                                          WHEN 'COMMON_MESSAGE' THEN 'common-messages' END AS menu
                  FROM config_object o
                 WHERE o.environment = :env AND o.object_type IN ('COMMON_CODE', 'COMMON_MESSAGE')
                   AND o.state = 'ACTIVE' AND o.current_version_id IS NOT NULL)
            SELECT t.object_id, t.object_code, t.menu,
                   ARRAY(SELECT p.action_code FROM admin_role_permission p
                          WHERE p.role_id = r.role_id AND p.scope_kind = 'OBJECT' AND p.scope_ref = t.object_id::text
                            AND p.effect = 'ALLOW' ORDER BY p.action_code) AS allowed,
                   ARRAY(SELECT p.action_code FROM admin_role_permission p
                          WHERE p.role_id = r.role_id AND p.scope_kind = 'OBJECT' AND p.scope_ref = t.object_id::text
                            AND p.effect = 'DENY' ORDER BY p.action_code) AS denied
              FROM targets t JOIN admin_role r ON r.environment = t.environment
             WHERE r.role_code = :group AND r.state = 'ACTIVE'
               AND t.menu || ':view' = ANY(:mine)
            """;
    private final JdbcClient db;

    RoleObjectScope(JdbcClient db) {
        this.db = db;
    }

    /** 조회 가능한 활성 대상만 반환한다. 기존 예외부터 보이고 검색으로 후보 수를 제한한다. */
    public List<Target> search(ManagementActor actor, String group, String text) {
        if (text.length() > 100 || text.chars().anyMatch(Character::isISOControl)) {
            throw SafeFailure.invalid("q", "검색어는 100자 이내로 입력하세요.");
        }
        return db.sql("SELECT * FROM (" + SOURCE + """
                   AND t.object_code ILIKE :query
                ) s ORDER BY cardinality(allowed) + cardinality(denied) DESC, menu, object_code LIMIT 100
                """).param("env", actor.environment()).param("group", group).param("mine", actor.permissions().toArray(String[]::new))
                .param("query", "%" + ListQuery.escape(text.strip()) + "%").query(RoleObjectScope::row).list();
    }

    /** 저장 요청의 대상과 메뉴를 DB에서 다시 찾고, 폐기와 엇갈리지 않게 설정 행을 잠근다. */
    Target lock(ManagementActor actor, String group, UUID object) {
        db.sql("SELECT object_id FROM config_object WHERE object_id = :object AND environment = :env FOR SHARE")
                .param("object", object).param("env", actor.environment()).query(UUID.class).optional()
                .orElseThrow(SafeFailure::missing);
        return db.sql(SOURCE + " AND t.object_id = :object").param("object", object)
                .param("env", actor.environment()).param("group", group).param("mine", actor.permissions().toArray(String[]::new))
                .query(RoleObjectScope::row).optional().orElseThrow(SafeFailure::missing);
    }

    private static Target row(java.sql.ResultSet row, int index) throws java.sql.SQLException {
        return new Target(row.getObject("object_id", UUID.class), row.getString("object_code"), row.getString("menu"),
                Set.of((String[]) row.getArray("allowed").getArray()), Set.of((String[]) row.getArray("denied").getArray()));
    }

    /** 원본의 개별 거부를 빠뜨린 복사본은 전체 허용으로 확대될 수 있다. 복사 권한이 없으면 등록도 취소한다. */
    void copy(ManagementActor actor, UUID source, UUID target) {
        if (!db.sql("""
                SELECT EXISTS (SELECT 1 FROM admin_role_permission
                               WHERE role_id = :source AND (scope_kind <> 'ALL' OR scope_ref IS NOT NULL))
                """).param("source", source).query(Boolean.class).single()) return;
        actor.require("role-groups:scope");
        db.sql("""
                INSERT INTO admin_role_permission(role_id, menu_code, action_code, effect, scope_kind, scope_ref)
                SELECT :target, menu_code, action_code, effect, scope_kind, scope_ref
                  FROM admin_role_permission
                 WHERE role_id = :source AND (scope_kind <> 'ALL' OR scope_ref IS NOT NULL)
                   AND (effect = 'DENY' OR action_code = ANY(:mine))
                """).param("target", target).param("source", source)
                .param("mine", actor.permissions().toArray(String[]::new)).update();
    }

    /** 현재 대상 한 건의 예외만 교체한다. 권한 키와 메뉴의 조합은 설치 원천으로 대조한다. */
    void store(UUID role, Target target, Set<String> keys, Set<String> denies) {
        var supported = Set.of(target.menu() + ":view", target.menu() + ":edit", target.menu() + ":status");
        if (!supported.containsAll(keys) || !supported.containsAll(denies)
                || !supported.containsAll(target.keys()) || !supported.containsAll(target.denies())
                || !java.util.Collections.disjoint(keys, denies)) {
            throw SafeFailure.invalid("keys", "대상 메뉴의 조회·수정·사용 중지 권한만 한 번씩 지정하세요.");
        }
        db.sql("DELETE FROM admin_role_permission WHERE role_id = :role AND scope_kind = 'OBJECT' AND scope_ref = :ref")
                .param("role", role).param("ref", target.id().toString()).update();
        int rows = db.sql("""
                INSERT INTO admin_role_permission(role_id, menu_code, action_code, effect, scope_kind, scope_ref)
                SELECT :role, menu_code, action_code,
                       CASE WHEN action_code = ANY(:keys) THEN 'ALLOW' ELSE 'DENY' END, 'OBJECT', :ref
                  FROM admin_menu_action WHERE action_code = ANY(:keys) OR action_code = ANY(:denies)
                """).param("role", role).param("ref", target.id().toString()).param("keys", keys.toArray(String[]::new))
                .param("denies", denies.toArray(String[]::new)).update();
        if (rows != keys.size() + denies.size()) throw SafeFailure.conflict();
    }

    /** 대상 선택과 예외 조회 결과다. 대상의 문서 내용·개인정보는 포함하지 않는다. */
    public record Target(UUID id, String code, String menu, Set<String> keys, Set<String> denies) {}
}
