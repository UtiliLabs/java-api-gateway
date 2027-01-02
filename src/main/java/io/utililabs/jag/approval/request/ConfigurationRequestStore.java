package io.utililabs.jag.approval.request;

import io.utililabs.jag.configuration.CandidateAuthority.Candidate;
import io.utililabs.jag.configuration.CandidateAuthority.Decision;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.TimeOrderedId;
import java.util.UUID;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 후보·참조 버전·작성 당시 문서를 한 요청으로 봉인한다. 기존 요청은 재사용하지 않는다. */
final class ConfigurationRequestStore {
    private final JdbcClient db;
    private static final JsonMapper JSON = JsonMapper.shared();

    ConfigurationRequestStore(JdbcClient db) {
        this.db = db;
    }

    record Request(UUID id, UUID applicant, Candidate candidate, String digest, String status, List<Candidate> members) {}

    /** 환경 잠금 안에서 저장 직후 수신·송신 구분과 활성 여부를 한 번에 대조한다. 불일치는 저장까지 취소한다. */
    void validateChannels(ManagementActor actor, Candidate candidate) {
        boolean invalid = db.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM config_reference edge
                    JOIN config_object o ON o.object_id=edge.object_id
                    JOIN config_version v ON v.version_id=edge.to_version_id
                    WHERE edge.from_version_id=:version AND (
                        o.environment<>:env OR o.object_type<>'ADAPTER' OR o.state<>'ACTIVE'
                        OR o.current_version_id IS DISTINCT FROM v.version_id
                        OR (v.document->>'enabled') IS DISTINCT FROM 'true'
                        OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v.document->'channels') c
                            WHERE c->>'enabled'='true' AND c->>'key'=edge.detail_key
                              AND c->>'function'=CASE edge.relation_kind WHEN 'SRC' THEN 'SERVER' WHEN 'TGT' THEN 'CLIENT' END)
                    ))
                """).param("version", candidate.version()).param("env", actor.environment()).query(Boolean.class).single();
        if (invalid) throw SafeFailure.invalid("document", "사용 중인 수신·송신 통신 설정을 다시 선택하세요.");
    }

    Request submit(ManagementActor actor, Candidate candidate, String reason) {
        return submit(actor, candidate, reason, null);
    }

    Request submit(ManagementActor actor, Candidate candidate, String reason, Request previous) {
        return submit(actor,candidate,reason,previous,List.of());
    }

    Request submit(ManagementActor actor, Candidate candidate, String reason, Request previous, List<Candidate> members) {
        var applicant = previous == null ? actor.userId() : previous.applicant();
        var id = TimeOrderedId.next();
        var digest = db.sql("""
                WITH source AS (
                    SELECT jsonb_build_object('candidate',CAST(:candidate AS jsonb),'document',v.document,
                           'approvalId',CAST(:id AS uuid),'applicant',CAST(:actor AS uuid),
                           'environment',CAST(:env AS text),'requestReason',CAST(:reason AS text),
                           'renewedFrom',CAST(:previous AS uuid),'submittedBy',CAST(:operator AS uuid),
                           'requestType',CASE WHEN o.current_version_id IS NULL THEN 'CREATE' ELSE 'CHANGE' END,
                           'members',CAST(:members AS jsonb),
                           'bases',(SELECT jsonb_object_agg(CAST(m.object_id AS text),m.current_version_id)
                               FROM config_object m JOIN jsonb_array_elements(CAST(:members AS jsonb)) x
                                 ON m.object_id=CAST(x->>'object' AS uuid) WHERE m.environment=o.environment),
                           'baseVersion',o.current_version_id) AS payload,v.digest
                      FROM config_version v JOIN config_object o ON o.object_id=v.object_id
                     WHERE v.version_id=:version AND v.object_id=:object AND v.state='SUBMITTED'
                       AND o.environment=:env AND v.secret_cipher IS NULL AND v.digest=decode(:digest,'hex')
                )
                INSERT INTO approval_request(approval_id,kind,environment,actor,target_ref,target_version_id,
                    requested_payload,digest,validation_digest,validated_at,status,request_reason,submitted_at)
                SELECT :id,'CONFIG',:env,:actor,:code,:version,payload,sha256(convert_to(CAST(payload AS text),'UTF8')),
                       digest,clock_timestamp(),'SUBMITTED',:reason,clock_timestamp() FROM source
                RETURNING encode(digest,'hex')
                """).param("id", id).param("candidate", JSON.writeValueAsString(candidate))
                 .param("members",JSON.writeValueAsString(members))
                .param("previous", previous == null ? null : previous.id(), java.sql.Types.OTHER)
                .param("operator", actor.userId()).param("actor", applicant).param("env", actor.environment()).param("reason", reason)
                .param("version", candidate.version()).param("object", candidate.object()).param("code", candidate.code())
                .param("digest", candidate.digest()).query(String.class).optional().orElseThrow(SafeFailure::conflict);
        return new Request(id, applicant, candidate, digest, "SUBMITTED",members);
    }

    Request lock(ManagementActor actor, UUID id, String digest) {
        return select(actor, id, digest, true);
    }

    Request select(ManagementActor actor, UUID id, String digest, boolean lock) {
        return db.sql("""
                SELECT a.actor, CAST(a.requested_payload->'candidate' AS text),a.status,
                       COALESCE(CAST(a.requested_payload->'members' AS text),'[]')
                  FROM approval_request a JOIN config_version v ON v.version_id=a.target_version_id
                  JOIN config_object o ON o.object_id=v.object_id
                 WHERE a.approval_id=:id AND a.environment=:env AND o.environment=a.environment AND a.kind='CONFIG'
                   AND a.requested_payload->'candidate' IS NOT NULL
                   AND a.target_ref=o.object_code AND a.digest=decode(:digest,'hex')
                   AND a.digest=sha256(convert_to(CAST(a.requested_payload AS text),'UTF8'))
                   AND a.validation_digest=v.digest AND a.validated_at IS NOT NULL
                   AND a.requested_payload->'document'=v.document
                   AND a.requested_payload->>'approvalId'=CAST(a.approval_id AS text)
                   AND a.requested_payload->>'applicant'=CAST(a.actor AS text)
                   AND a.requested_payload->'candidate'->>'version'=CAST(v.version_id AS text)
                """ + (lock ? " FOR UPDATE OF a" : "")).param("id",id).param("env",actor.environment()).param("digest",digest)
                .query((r,i) -> new Request(id, r.getObject(1, UUID.class), JSON.readValue(r.getString(2), Candidate.class),
                        digest, r.getString(3),List.of(JSON.readValue(r.getString(4),Candidate[].class)))).optional().orElseThrow(SafeFailure::conflict);
    }

    java.util.List<TradeApprovalService.ReferenceChange> changes(ManagementActor actor, Candidate before, Candidate after) {
        if (before.dependencies().equals(after.dependencies())) return java.util.List.of();
        return db.sql("""
                WITH old_ids AS (SELECT CAST(value AS uuid) AS id FROM jsonb_array_elements_text(CAST(:old AS jsonb))),
                     new_ids AS (SELECT CAST(value AS uuid) AS id FROM jsonb_array_elements_text(CAST(:new AS jsonb)))
                SELECT o.object_type, o.object_code, max(v.revision) FILTER (WHERE prev.id IS NOT NULL),
                       max(v.revision) FILTER (WHERE curr.id IS NOT NULL)
                  FROM config_version v JOIN config_object o ON o.object_id=v.object_id
                  LEFT JOIN old_ids prev ON prev.id=v.version_id LEFT JOIN new_ids curr ON curr.id=v.version_id
                 WHERE o.environment=:env AND ((prev.id IS NULL) <> (curr.id IS NULL))
                 GROUP BY o.object_id,o.object_type,o.object_code ORDER BY o.object_type,o.object_code
                """).param("old", JSON.writeValueAsString(before.dependencies()))
                .param("new", JSON.writeValueAsString(after.dependencies())).param("env", actor.environment())
                .query((r,i) -> new TradeApprovalService.ReferenceChange(r.getString(1), r.getString(2),
                        r.getObject(3, Long.class), r.getObject(4, Long.class))).list();
    }

    String decide(ManagementActor actor, Request request, Decision decision, String reason) {
        String status = switch (decision) {
            case APPROVE -> "APPROVED";
            case REJECT -> "REJECTED";
            case WITHDRAW -> "WITHDRAWN";
        };
        int changed = db.sql("""
                UPDATE approval_request SET status=:status, approver=:actor, decision_reason=:reason,
                       decided_at=clock_timestamp()
                 WHERE approval_id=:id AND environment=:env AND kind='CONFIG' AND status='SUBMITTED'
                   AND digest=decode(:digest,'hex') AND target_version_id=:version
                """).param("status",status).param("actor",actor.userId()).param("reason",reason)
                .param("id",request.id()).param("env",actor.environment()).param("digest",request.digest())
                .param("version",request.candidate().version()).update();
        if (changed != 1) throw SafeFailure.conflict();
        return status;
    }
}
