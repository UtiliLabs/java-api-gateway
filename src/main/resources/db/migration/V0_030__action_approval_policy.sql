-- 기능이 지원하는 결재 기본값. 두 값이 NULL이면 결재 절차가 없는 조회·이동 등이다.
-- 필수와 권한자의 즉시 승인을 분리한다. 생략 시 즉시 승인 버튼은 제공하지 않는다.
ALTER TABLE admin_menu_action
    ADD COLUMN approval_required boolean,
    ADD COLUMN instant_allowed boolean,
    ADD CONSTRAINT approval_mode_pair CHECK (
      (approval_required IS NULL) = (instant_allowed IS NULL) AND
      (approval_required OR NOT instant_allowed));

-- 거래 작성 및 사용 중지·재사용의 초기값. 콘솔에서 그룹별 설정을 변경하며 기본 복귀 시 이 값을 다시 쓴다.
UPDATE admin_menu_action SET approval_required=true, instant_allowed=true
 WHERE action_code IN ('apis:edit','apis:status');

-- 그룹이 속한 환경에서 메뉴·행위 한 건만 재정의한다. 권한 교체로 행위가 해제되어도 권한을 복구하지 않는다.
CREATE TABLE admin_approval_policy (
    role_id uuid NOT NULL REFERENCES admin_role,
    menu_code varchar(64) NOT NULL,
    action_code varchar(128) NOT NULL,
    required boolean NOT NULL,
    allow_instant boolean NOT NULL,
    PRIMARY KEY (role_id,menu_code,action_code),
    FOREIGN KEY (menu_code,action_code) REFERENCES admin_menu_action ON UPDATE CASCADE,
    CHECK (required OR NOT allow_instant)
);

-- 기본값은 설치 권한만 쓴다. 운영 계정은 그룹별 재정의만 편집한다.
GRANT SELECT, INSERT, UPDATE, DELETE ON admin_approval_policy TO "${jagRuntimeRole}";

-- 결재 생략은 검증된 새 신청에만 허용한다. 불변 신청에 시스템 결정 근거를 넣고 결재자를 위조하지 않는다.
ALTER TABLE approval_request DROP CONSTRAINT approval_decider,
    ADD CONSTRAINT approval_decider CHECK (
        status NOT IN ('APPROVED','APPLIED') OR (decided_at IS NOT NULL AND submitted_at IS NOT NULL AND (
            approver IS NOT NULL OR
            (kind='CONFIG' AND requested_payload @> '{"decisionBy":"SYSTEM"}'
                AND requested_payload ? 'deploymentId' AND validation_digest IS NOT NULL) OR
            (kind='CONFIG' AND requested_payload @> '{"decisionBy":"SYSTEM","approvalMode":"SKIP"}'
                AND target_version_id IS NOT NULL AND validation_digest IS NOT NULL AND validated_at IS NOT NULL
                AND (requested_payload->>'approvalId'=approval_id::text) IS TRUE
                AND (requested_payload->>'environment'=environment) IS TRUE
                AND (requested_payload->'candidate'->>'version'=target_version_id::text) IS TRUE
                AND digest=sha256(convert_to(requested_payload::text,'UTF8'))) OR
            (kind='OPERATION' AND requested_payload @> '{"decisionBy":"SYSTEM","operation":"MAINTENANCE"}'
                AND requested_payload ?& ARRAY['controlGroup','generation','revision','targets','environment']
                AND (requested_payload->>'controlGroup'=target_ref) IS TRUE
                AND (requested_payload->>'environment'=environment) IS TRUE
                AND (jsonb_typeof(requested_payload->'targets')='array') IS TRUE
                AND validated_at IS NOT NULL AND validation_digest IS NOT NULL
                AND octet_length(validation_digest)=32 AND octet_length(digest)=32
                AND digest=sha256(convert_to(requested_payload::text,'UTF8')))
        )));
