package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.shared.ObjectAccess;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 관리자의 유효한 권한 그룹과 실효 권한을 계산한다. 같은 권한 키를 한 그룹이라도 거부하면 허용보다 거부가 우선한다.
 * 요청 트랜잭션 안에서 매번 DB를 읽고 결과를 보관하지 않으므로 회수한 권한이 다음 요청부터 바로 반영된다.
 */
public final class AdminAccessQuery implements io.utililabs.jag.shared.ObjectScopeReader {
    private static final String MEMBERSHIP = """
              FROM admin_user_role ur JOIN admin_role r ON r.role_id = ur.role_id
             WHERE ur.user_id = :user AND r.environment = :env AND r.enabled AND r.state = 'ACTIVE'
               AND ur.valid_from <= CURRENT_TIMESTAMP AND (ur.valid_to IS NULL OR ur.valid_to > CURRENT_TIMESTAMP)
            """;
    private static final String ASSIGNED = MEMBERSHIP + " AND ur.scope_type = 'ALL' AND ur.scope_id IS NULL ";
    private final JdbcClient db;
    private final String environment;
    private final Set<String> disabledMenus;

    /** 설치 환경과, 이 설치에서 꺼진 기능 모듈이 소유한 메뉴를 고정한다. */
    public AdminAccessQuery(JdbcClient db, String environment, Set<String> disabledMenus) {
        this.db = db;
        this.environment = environment;
        this.disabledMenus = Set.copyOf(disabledMenus);
    }

    /** 지금 요청에 쓸 수 있는 권한이다. 꺼진 기능의 권한은 부여되어 있어도 뺀다. */
    public Set<String> usable(UUID user) {
        return granted(user).stream().filter(key -> !disabledMenus.contains(key.substring(0, key.indexOf(':'))))
                .collect(Collectors.toUnmodifiableSet());
    }

    /** 부여된 권한 전체다. 권한의 넓고 좁음을 비교할 때는 꺼진 기능도 포함해야 나중에 켰을 때 상승이 생기지 않는다. */
    public Set<String> granted(UUID user) {
        // 특정 대상만 허용한 권한을 전체 허용으로 늘리지 않는다. 대상별 거부가 하나라도 있으면
        // 범위를 지정하지 않은 요청과 전체 권한 위임에는 이 키를 사용할 수 없다.
        return Set.copyOf(db.sql("""
                WITH membership AS (SELECT ur.role_id, ur.scope_type, ur.scope_id
                """ + MEMBERSHIP + """
                )
                SELECT p.action_code FROM membership m JOIN admin_role_permission p ON p.role_id = m.role_id
                 GROUP BY p.action_code
                HAVING bool_and(p.effect = 'ALLOW')
                   AND bool_or(m.scope_type = 'ALL' AND m.scope_id IS NULL
                               AND p.scope_kind = 'ALL' AND p.scope_ref IS NULL)
                """).param("user", user).param("env", environment).query(String.class).list());
    }

    /** 화면 진입에 쓰는 키다. 대상 제한이 있는 행위는 실제 처리 시 개별 대상까지 다시 검사한다. */
    public Set<String> visible(UUID user) {
        var keys = new HashSet<>(usable(user));
        objectScopes(user).forEach((key, scope) -> {
            if (scope.present()) keys.add(key);
        });
        return Set.copyOf(keys);
    }

    /** 계정 배정과 권한 행의 교집합을 구한다. 미지원 범위의 허용은 무시하고 거부는 보수적으로 유지한다. */
    public Map<String, ObjectAccess> objectScopes(UUID user) {
        // 결재 메뉴는 등록된 편집 정책에서 찾는다. 운영 명령이나 권한 위임에 객체 범위를 확대하지 않는다.
        var rules = new HashMap<String, ObjectRules>();
        db.sql("""
                WITH membership AS (SELECT ur.role_id, ur.scope_type, ur.scope_id
                """ + MEMBERSHIP + """
                )
                SELECT p.action_code, p.effect, m.scope_type, m.scope_id, p.scope_kind, p.scope_ref
                  FROM membership m JOIN admin_role_permission p ON p.role_id = m.role_id
                 WHERE p.action_code IN ('instances:view','instances:operate','instances:resync','instances:export',
                                         'common-codes:view','common-codes:edit','common-codes:status','common-codes:sync',
                                         'common-messages:view','common-messages:edit','common-messages:status','common-messages:sync',
                                         'common-codes:export','common-codes:import','common-messages:export','common-messages:import')
                    OR (split_part(p.action_code,':',2) IN ('view','edit','status','request','approve','sync',
                                                            'delete','delete-draft','export','import')
                        AND EXISTS (SELECT 1 FROM admin_menu_action a
                                    WHERE a.menu_code=p.menu_code AND a.approval_required IS NOT NULL
                                      AND a.action_code=split_part(p.action_code,':',1)||':edit'))
                """).param("user", user).param("env", environment).query(row -> {
                    var key = row.getString("action_code");
                    if (disabledMenus.contains(key.substring(0, key.indexOf(':')))) return;
                    rules.computeIfAbsent(key, _ -> new ObjectRules()).add("ALLOW".equals(row.getString("effect")),
                            row.getString("scope_type"), row.getObject("scope_id", UUID.class),
                            row.getString("scope_kind"), row.getString("scope_ref"));
                });
        var result = new HashMap<String, ObjectAccess>();
        rules.forEach((key, value) -> result.put(key, value.resolve()));
        return Map.copyOf(result);
    }

    /** 그룹 위임 시 비교할 허용 키다. 일부 대상에게만 주는 권한도 요청자의 전체 권한 안에 있어야 한다. */
    public Set<String> grantedBy(UUID role) {
        return Set.copyOf(db.sql("""
                SELECT DISTINCT p.action_code FROM admin_role_permission p
                 WHERE p.role_id = :role AND p.effect = 'ALLOW'
                """).param("role", role).query(String.class).list());
    }

    /** 화면 머리에 보일 대표 그룹이다. 유효한 그룹이 없으면 비어 있고 로그인할 수 없다. */
    public Optional<Group> primary(UUID user) {
        return groups(user).stream().findFirst();
    }

    /** 지금 유효한 그룹을 ID 순으로 읽는다. */
    public List<Group> groups(UUID user) {
        return db.sql("SELECT r.role_id, r.role_code, r.name " + ASSIGNED + " ORDER BY r.role_code")
                .param("user", user).param("env", environment)
                .query((r, _) -> new Group(r.getObject(1, UUID.class), r.getString(2), r.getString(3))).list();
    }

    /** 권한 그룹의 표시 정보다. */
    public record Group(UUID id, String code, String name) {}
}
