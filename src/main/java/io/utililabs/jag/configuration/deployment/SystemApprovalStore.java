package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.shared.TimeOrderedId;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 운영본의 재검증 근거를 같은 저장 트랜잭션에서 기록한다. 거래 후보를 만들거나 진행 상태를 변경하지 않는다. */
final class SystemApprovalStore {
    private final JdbcClient db;

    SystemApprovalStore(JdbcClient db) {
        this.db = db;
    }

    private record Impact(UUID object, String code, UUID version, long revision, String digest) {}

    UUID record(String environment, UUID owner, UUID job, DeploymentPlan plan, List<ConfigurationItem<?>> trades) {
        UUID cause = TimeOrderedId.next();
        var first = plan.changes().getFirst();
        var impacts = trades.stream().map(item -> new Impact(item.id(), item.code(), item.version(),
                item.revision(), item.digest())).toList();
        // 여러 설정이 같은 거래를 가리키더라도 원인 묶음에 한 번만 연결한다. 본문과 개인키는 복제하지 않는다.
        int rows = db.sql("""
                WITH inputs AS (
                    SELECT CAST(:impacts AS jsonb) AS impacted, CAST(:changes AS jsonb) AS changes
                ), decisions AS (
                    SELECT CAST(:cause AS uuid) AS id,CAST(:code AS text) AS code,CAST(:version AS uuid) AS version,
                           jsonb_build_object('decisionBy','SYSTEM','deploymentId',CAST(:job AS uuid),
                              'changes',changes,'impacted_apis',impacted) AS payload
                      FROM inputs
                    UNION ALL
                    SELECT gen_random_uuid(), entry->>'code', CAST(entry->>'version' AS uuid),
                           jsonb_build_object('decisionBy','SYSTEM','deploymentId',CAST(:job AS uuid),
                              'cause_approval_id',CAST(:cause AS uuid),'trade',entry)
                      FROM inputs CROSS JOIN LATERAL jsonb_array_elements(impacted) AS impact(entry)
                ), sealed AS (
                    SELECT *,sha256(convert_to(CAST(payload AS text),'UTF8')) AS digest FROM decisions
                )
                INSERT INTO approval_request(approval_id,kind,environment,actor,target_ref,target_version_id,
                    requested_payload,digest,validation_digest,validated_at,status,request_reason,decision_reason,
                    created_at,submitted_at,decided_at)
                SELECT id,'CONFIG',:env,:owner,code,version,payload,digest,digest,transaction_timestamp(),
                       'APPROVED',:reason,'시스템 승인(관리 메뉴)',transaction_timestamp(),
                       transaction_timestamp(),transaction_timestamp() FROM sealed
                """).param("impacts",JsonMapper.shared().writeValueAsString(impacts))
                .param("changes",JsonMapper.shared().writeValueAsString(plan.changes()))
                .param("cause",cause).param("code",first.code()).param("version",first.version(),java.sql.Types.OTHER)
                .param("job",job,java.sql.Types.OTHER).param("env",environment).param("owner",owner)
                .param("reason",plan.reason() == null ? "관리 메뉴 저장" : plan.reason()).update();
        if (rows != impacts.size()+1) throw new IllegalStateException("영향 거래 승인 기록 수가 다릅니다.");
        return cause;
    }
}
