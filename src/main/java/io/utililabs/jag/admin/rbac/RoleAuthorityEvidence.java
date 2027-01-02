package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.shared.JdbcRows;
import static java.util.Objects.requireNonNull;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;

import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.SecurityAuthorityObserver;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 각 관리 인스턴스가 읽은 권한 그룹 버전을 현재 기동에 결박한다.
 * 인가의 근거는 요청 시 읽은 DB 권한과 세션 세대다. 확인 기록의 지연은 권한 회수를 지연시키지 않는다.
 */
public final class RoleAuthorityEvidence implements SecurityAuthorityObserver {
    private static final String OBSERVED = """
            n.boot_id IS NOT NULL AND n.lease_until > CURRENT_TIMESTAMP AND c.status_code = 'SUCCESS'
            AND c.applied_generation = %s
            """.formatted(RowRevision.column("r"));
    private static final String NODES = """
            FROM node_instance n LEFT JOIN node_cache_state c
              ON c.node_id = n.node_id AND c.boot_id = n.boot_id AND c.domain_code = 'RBAC:' || r.role_code
            WHERE n.environment = r.environment AND n.management_port IS NOT NULL AND n.state<>'EXCLUDED'
            """;
    /** 등록된 관리 노드가 없거나 응답이 없으면 전체 적용으로 표시하지 않는다. */
    static final String APPLICATION = """
            (SELECT CASE WHEN count(*) = 0 THEN 'UNKNOWN'
                   WHEN count(*) FILTER (WHERE %1$s) = count(*) THEN 'APPLIED'
                   WHEN count(*) FILTER (WHERE %1$s) > 0 THEN 'PARTIAL'
                   WHEN bool_or(n.lease_until IS NULL OR n.lease_until <= CURRENT_TIMESTAMP) THEN 'UNKNOWN'
                   ELSE 'NOT_APPLIED' END %2$s)
            """.formatted(OBSERVED, NODES);

    private final JdbcClient db;
    private final String environment;

    RoleAuthorityEvidence(JdbcClient db, String environment) {
        this.db = db;
        this.environment = environment;
    }

    /**
     * 관리 역할에서만 대조한다. 기동·버전이 같은 행은 다시 쓰지 않는다.
     * 여러 그룹이 한꺼번에 바뀌어도 한 주기에 최대 64건만 기록한다.
     */
    @Override
    public void observe(NodeIdentity node) {
        db.sql(requireNonNull("""
                INSERT INTO node_cache_state (node_id, boot_id, domain_code, desired_generation, applied_generation,
                                              last_attempt_at, last_success_at, status_code)
                SELECT n.node_id, n.boot_id, 'RBAC:' || r.role_code, %1$s, %1$s,
                       clock_timestamp(), clock_timestamp(), 'SUCCESS'
                  FROM node_instance n JOIN admin_role r ON r.environment = n.environment AND r.state = 'ACTIVE'
                  LEFT JOIN node_cache_state c ON c.node_id = n.node_id AND c.domain_code = 'RBAC:' || r.role_code
                 WHERE n.node_id = :node AND n.boot_id = :boot AND n.environment = :env
                   AND n.management_port IS NOT NULL AND n.lease_until > CURRENT_TIMESTAMP
                   AND (c.boot_id IS DISTINCT FROM n.boot_id OR c.applied_generation IS DISTINCT FROM %1$s
                        OR c.status_code <> 'SUCCESS')
                 ORDER BY r.role_code LIMIT 64
                ON CONFLICT (node_id, domain_code) DO UPDATE
                   SET boot_id = EXCLUDED.boot_id, desired_generation = EXCLUDED.desired_generation,
                       applied_generation = EXCLUDED.applied_generation, last_attempt_at = EXCLUDED.last_attempt_at,
                       last_success_at = EXCLUDED.last_success_at, status_code = EXCLUDED.status_code, reason_code = NULL
                """.formatted(RowRevision.column("r"))))
                .param("node", node.id()).param("boot", node.boot()).param("env", environment).update();
    }

    /** 관리 환경과 조회 권한을 확인한 뒤 한 SQL 시점의 그룹 버전·세션 차단·노드 결과를 읽는다. */
    public List<Confirmation> confirmations(String code) {
        var rows = db.sql(requireNonNull("""
                SELECT %s AS revision, e.min_epoch, e.max_epoch, e.fenced, a.*
                  FROM admin_role r
                  CROSS JOIN LATERAL (
                     SELECT min(u.auth_epoch) AS min_epoch, max(u.auth_epoch) AS max_epoch,
                            count(s.session_id) FILTER (WHERE s.auth_epoch <> u.auth_epoch OR s.revoked_at IS NOT NULL) AS fenced
                       FROM admin_user u LEFT JOIN admin_session s ON s.user_id = u.user_id AND s.kind = 'SESSION'
                        AND s.expires_at > CURRENT_TIMESTAMP
                      WHERE u.state = 'ACTIVE' AND EXISTS (SELECT 1 FROM admin_user_role ur
                                WHERE ur.role_id = r.role_id AND ur.user_id = u.user_id)
                  ) e
                  LEFT JOIN LATERAL (
                     SELECT n.node_name, c.last_success_at,
                            CASE WHEN %s THEN 'APPLIED'
                                 WHEN n.lease_until IS NULL OR n.lease_until <= CURRENT_TIMESTAMP THEN 'UNKNOWN'
                                 ELSE 'NOT_APPLIED' END AS result
                     %s
                  ) a ON true
                 WHERE r.environment = :env AND r.role_code = :code AND r.state = 'ACTIVE'
                 ORDER BY a.node_name
                """.formatted(RowRevision.column("r"), OBSERVED, NODES)))
                .param("env", environment).param("code", code).query((rs, _) -> {
                    var at = JdbcRows.value(rs, "last_success_at", OffsetDateTime.class);
                    return new Confirmation(rs.getLong("revision"), rs.getObject("min_epoch", Long.class),
                            rs.getObject("max_epoch", Long.class), rs.getLong("fenced"), rs.getString("node_name"),
                            rs.getString("result"), at == null ? null : at.toInstant());
                }).list();
        if (rows.isEmpty()) {
            throw SafeFailure.missing();
        }
        return rows;
    }

    /** 노드가 없으면 node·result·checkedAt이 null인 그룹 요약 한 건이다. 계정이 없으면 세대 범위도 null이다. */
    public record Confirmation(long revision, Long minEpoch, Long maxEpoch, long fenced, String node, String result,
                               Instant checkedAt) {}
}
