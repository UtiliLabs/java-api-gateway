package io.utililabs.jag.admin.guard;

import java.util.UUID;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.audit.AuditOutcome;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 변경 요청의 중복 실행과 거절을 감사 원장으로 판정한다. 별도 요청 표를 두지 않고, 성공한 변경이 같은 트랜잭션에 남긴
 * 감사 기록을 멱등 키로 다시 찾는다. 응답을 받지 못한 화면은 같은 키로 실제 저장 여부를 확인한다.
 */
public final class AdminChangeLedger {
    private final JdbcClient db;
    private final AdministrationAudit audit;
    private final TransactionTemplate separate;
    private final String environment;

    AdminChangeLedger(JdbcClient db, AdministrationAudit audit, TransactionTemplate separate, String environment) {
        this.db = db;
        this.audit = audit;
        this.separate = separate;
        this.environment = environment;
    }

    /**
     * 같은 키의 변경이 이미 저장되었으면 거절한다. 같은 키를 쓰는 동시 요청은 앞선 트랜잭션이 끝날 때까지 기다린다.
     * 변경 트랜잭션 안에서 업무 처리 전에 부른다.
     */
    void claim(UUID user, String key) {
        // 저장 확인도 사용자별이다. 다른 사용자가 같은 요청 키를 보내도 서로 대기하지 않는다.
        db.sql("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))").param("key", user + ":" + key)
                .query((r, n) -> true).single();
        if (done(user, key)) {
            throw SafeFailure.conflict("API.DUPLICATE", "이미 처리한 요청입니다. 최신 상태를 다시 조회하세요.");
        }
    }

    /** 본인이 그 키로 보낸 변경이 저장되었는지 확인한다. 다른 사람의 요청은 없는 것과 같다. */
    public boolean done(UUID user, String key) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM audit_event
                                WHERE environment = :env AND correlation_id = :key AND actor_id = :user
                                  AND outcome = 'SUCCESS')
                """).param("env", environment).param("key", key).param("user", user).query(Boolean.class).single();
    }

    /**
     * 거절된 변경을 별도 트랜잭션에 남긴다. 업무 변경이 모두 취소된 뒤에 부른다. 기록하지 못하면 거절 응답 대신
     * 저장 장애로 알린다. 권한 밖 시도가 흔적 없이 지나가지 않게 하기 위해서다.
     */
    void rejected(AdminRequest request, String permission, SafeFailure refusal) {
        var subject = request.authentication().subject();
        String menu = permission == null ? "account" : permission.substring(0, permission.indexOf(':'));
        var entry = AuditEntry.of(action(permission), menu, null, request.path())
                .failed(AuditOutcome.FAIL, refusal.code()).summary(refusal.getMessage());
        separate.executeWithoutResult(status -> audit.record(environment, subject.user(), request.trace(), entry));
    }

    /** 권한 키의 행위를 이력에서 찾을 수 있는 종류로 바꾼다. */
    private static AuditAction action(String permission) {
        if (permission == null) {
            return AuditAction.SAVE;
        }
        return switch (permission.substring(permission.indexOf(':') + 1)) {
            case "grant", "scope" -> AuditAction.PERMISSION;
            case "status" -> AuditAction.STATUS;
            case "delete" -> AuditAction.DELETE;
            case "request" -> AuditAction.REQUEST;
            case "approve" -> AuditAction.APPROVE;
            case "sync" -> AuditAction.SYNC_ALL;
            case "operate" -> AuditAction.OPERATE;
            case "execute" -> AuditAction.RUN;
            case "import" -> AuditAction.IMPORT;
            case "export" -> AuditAction.EXPORT;
            case "sensitive" -> AuditAction.REVEAL;
            default -> AuditAction.SAVE;
        };
    }
}
