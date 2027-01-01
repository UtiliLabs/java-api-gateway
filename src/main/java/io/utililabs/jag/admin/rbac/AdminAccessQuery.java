package io.utililabs.jag.admin.rbac;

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
public final class AdminAccessQuery {
    private static final String ASSIGNED = """
              FROM admin_user_role ur JOIN admin_role r ON r.role_id = ur.role_id
             WHERE ur.user_id = :user AND ur.scope_type = 'ALL' AND ur.scope_id IS NULL
               AND r.environment = :env AND r.enabled AND r.state = 'ACTIVE'
               AND ur.valid_from <= CURRENT_TIMESTAMP AND (ur.valid_to IS NULL OR ur.valid_to > CURRENT_TIMESTAMP)
            """;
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
        return Set.copyOf(db.sql("""
                SELECT p.action_code FROM admin_role_permission p
                 WHERE p.scope_kind = 'ALL' AND p.scope_ref IS NULL AND p.role_id IN (SELECT ur.role_id
                """ + ASSIGNED + ") GROUP BY p.action_code HAVING bool_and(p.effect = 'ALLOW')")
                .param("user", user).param("env", environment).query(String.class).list());
    }

    /** 그룹 하나가 주는 권한이다. 사용 중지된 그룹도 다시 켜면 효력이 생기므로 상태와 무관하게 계산한다. */
    public Set<String> grantedBy(UUID role) {
        return Set.copyOf(db.sql("""
                SELECT p.action_code FROM admin_role_permission p
                 WHERE p.role_id = :role AND p.scope_kind = 'ALL' AND p.scope_ref IS NULL
                 GROUP BY p.action_code HAVING bool_and(p.effect = 'ALLOW')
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
                .query((r, n) -> new Group(r.getObject(1, UUID.class), r.getString(2), r.getString(3))).list();
    }

    /** 권한 그룹의 표시 정보다. */
    public record Group(UUID id, String code, String name) {}
}
