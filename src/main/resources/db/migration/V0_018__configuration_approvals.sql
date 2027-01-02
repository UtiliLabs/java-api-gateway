-- 설정 신청 원문과 검증 근거는 추가만 허용한다. 결정 시에는 상태와 결정자·사유·시각만 바꿀 수 있다.
GRANT INSERT ON approval_request TO "${jagRuntimeRole}";
GRANT UPDATE (status,approver,decision_reason,decided_at) ON approval_request TO "${jagRuntimeRole}";

-- 하나의 설정 버전에 신청 취소 이력은 여럿 남을 수 있으나 동시에 결정 가능한 신청은 한 건뿐이다.
CREATE UNIQUE INDEX approval_pending_version ON approval_request(environment,target_version_id)
    WHERE kind='CONFIG' AND status='SUBMITTED';
CREATE INDEX approval_actor_history ON approval_request(environment,actor,created_at DESC,approval_id);
CREATE INDEX approval_target_history ON approval_request(target_version_id,created_at DESC)
    WHERE target_version_id IS NOT NULL;

-- 관리 메뉴의 자동 결정은 요청 관리자와 실제 결정 주체를 구분한다. 사람을 시스템 승인자로 기록하지 않는다.
ALTER TABLE approval_request DROP CONSTRAINT approval_request_check,
    ADD CONSTRAINT approval_decider CHECK (
        status NOT IN ('APPROVED','APPLIED') OR (decided_at IS NOT NULL AND submitted_at IS NOT NULL AND
        (approver IS NOT NULL OR (kind='CONFIG' AND requested_payload @> '{"decisionBy":"SYSTEM"}'
            AND requested_payload ? 'deploymentId' AND validation_digest IS NOT NULL))));
CREATE INDEX approval_cause ON approval_request(environment,(requested_payload->>'cause_approval_id'))
    WHERE kind='CONFIG' AND requested_payload ? 'cause_approval_id';
