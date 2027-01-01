package io.utililabs.jag.audit;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.TimeOrderedId;
import java.sql.Types;
import java.util.LinkedHashMap;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;

/**
 * 관리자·설치 작업의 필수 감사 기록을 호출자의 권위 저장과 같은 트랜잭션에 남긴다.
 * 비밀번호·개인정보·전문은 받지 않는다. 저장 실패를 삼키면 변경만 남으므로 호출자에게 전파한다.
 */
public final class AdministrationAudit {
    private final JdbcClient jdbc;

    /** 작업 원천과 같은 DataSource를 사용하는 비어 있지 않은 JDBC 클라이언트를 받는다. */
    public AdministrationAudit(JdbcClient jdbc) {
        this.jdbc = Objects.requireNonNull(jdbc);
    }

    /** 인증된 관리자의 작업을 기록한다. 환경과 요청 상관 ID는 서버가 확정한 주체에서 가져온다. */
    public UUID record(ManagementActor actor, AuditEntry entry) {
        return append(actor.environment(), actor.userId(), actor.correlation(), entry);
    }

    /**
     * 로그인 전 단계와 설치처럼 {@link ManagementActor}가 없는 작업을 기록한다. 시스템 작업은 actorId가 null이다.
     * 확인되지 않은 로그인 시도는 행위자로 적지 않고 대상에만 적는다.
     */
    public UUID record(String environment, UUID actorId, String correlation, AuditEntry entry) {
        return append(environment, actorId, correlation, entry);
    }

    private UUID append(String environment, UUID actorId, String correlation, AuditEntry entry) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("감사는 변경 트랜잭션에서만 기록할 수 있습니다.");
        }
        UUID id = TimeOrderedId.next();
        jdbc.sql("""
                INSERT INTO audit_event
                    (audit_id, actor_id, actor_kind, action, environment, object_type, object_id,
                     approval_id, operation_job_id, deployment_id, correlation_id, outcome, error_code,
                     occurred_at, detail_storage_mode, safe_diff, reason)
                VALUES (:id, :actor, :kind, :action, :env, :type, :object, :approval, :job, :deployment,
                        :correlation, :outcome, :code, clock_timestamp(), 'PLAIN', CAST(:diff AS jsonb), :reason)
                """)
                .param("id", id)
                .param("actor", actorId, Types.OTHER)
                .param("kind", actorId == null ? "SYSTEM" : "USER")
                .param("action", entry.action().name())
                .param("env", environment)
                .param("type", entry.objectType())
                .param("object", entry.objectId(), Types.OTHER)
                .param("approval", entry.approvalId(), Types.OTHER)
                .param("job", entry.jobId(), Types.OTHER)
                .param("deployment", entry.deploymentId(), Types.OTHER)
                .param("correlation", correlation)
                .param("outcome", entry.outcome().name())
                .param("code", entry.code(), Types.VARCHAR)
                .param("diff", detail(entry))
                .param("reason", entry.reason(), Types.VARCHAR)
                .update();
        return id;
    }

    private static String detail(AuditEntry entry) {
        var detail = new LinkedHashMap<String, Object>();
        detail.put("target", entry.target());
        detail.put("summary", entry.summary());
        detail.put("changes", entry.changes());
        return JsonMapper.shared().writeValueAsString(detail);
    }
}
