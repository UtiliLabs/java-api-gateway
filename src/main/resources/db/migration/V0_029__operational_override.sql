-- 서비스 통제는 설정 배포와 구분한다. 초안은 실행 근거가 없으며 업무 노드는 승인된 예약과 긴급 명령만 사용한다.
-- 한 요청의 여러 대상은 같은 그룹·변경 번호로 저장하고, 연결 서버 ID와 소속 통신 설정까지 고정한다.
CREATE TABLE operational_override (
    override_id uuid PRIMARY KEY,
    control_group_id uuid NOT NULL,
    environment varchar NOT NULL REFERENCES active_release(environment),
    target_kind varchar NOT NULL CHECK (target_kind IN ('ALL','SRC','TGT','ENDPOINT','API')),
    target_id uuid,
    target_version_id uuid,
    FOREIGN KEY(environment,target_id) REFERENCES config_object(environment,object_id),
    FOREIGN KEY(target_id,target_version_id) REFERENCES config_version(object_id,version_id),
    channel_key varchar,
    endpoint_id uuid,
    mode varchar NOT NULL CHECK (mode IN ('PLANNED','EMERGENCY')),
    start_at timestamptz NOT NULL,
    end_at timestamptz,
    timezone varchar NOT NULL,
    -- 일반 응답 정책을 참조하는 경우만 저장한다. 직접 입력한 본문은 별도의 메시지 버전을 만들지 않는다.
    message_version_id uuid REFERENCES config_version(version_id),
    priority integer NOT NULL,
    response_mode varchar NOT NULL CHECK (response_mode IN ('DEFAULT','CUSTOM')),
    response_status smallint,
    content_type varchar,
    charset varchar,
    response_body text,
    state varchar NOT NULL CHECK (state IN ('DRAFT','SCHEDULED','ACTIVE','CANCELED','ENDED','DELETED')),
    reason varchar(500) NOT NULL CHECK (btrim(reason)<>''),
    created_by uuid NOT NULL REFERENCES admin_user,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    approval_id uuid REFERENCES approval_request,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
    epoch bigint NOT NULL CHECK (epoch>=0),
    CHECK ((target_kind='ALL')=(target_id IS NULL)),
    CHECK ((target_kind='ALL')=(target_version_id IS NULL)),
    CHECK ((target_kind IN ('SRC','TGT','ENDPOINT'))=(channel_key IS NOT NULL)),
    CHECK (channel_key IS NULL OR btrim(channel_key)<>''),
    CHECK ((target_kind='ENDPOINT')=(endpoint_id IS NOT NULL)),
    CHECK (end_at IS NULL OR start_at<end_at),
    CHECK (mode<>'PLANNED' OR end_at IS NOT NULL),
    CHECK (mode<>'EMERGENCY' OR state IN ('ACTIVE','ENDED')),
    CHECK (state NOT IN ('DRAFT','DELETED') OR approval_id IS NULL),
    CHECK (mode<>'PLANNED' OR state IN ('DRAFT','DELETED') OR approval_id IS NOT NULL),
    CHECK ((response_mode='DEFAULT' AND response_status IS NULL AND content_type IS NULL AND charset IS NULL AND response_body IS NULL)
        OR (response_mode='CUSTOM' AND message_version_id IS NULL AND response_status IS NOT NULL AND response_status BETWEEN 400 AND 599
            AND content_type IS NOT NULL AND charset IS NOT NULL AND response_body IS NOT NULL AND btrim(response_body)<>''))
);
CREATE UNIQUE INDEX override_target ON operational_override
    (environment,control_group_id,target_kind,target_id,channel_key,endpoint_id) NULLS NOT DISTINCT;
CREATE INDEX override_period ON operational_override(environment,start_at,end_at)
    WHERE state IN ('ACTIVE','SCHEDULED');
CREATE INDEX override_owner ON operational_override(environment,created_by,created_at DESC) WHERE state='DRAFT';

-- 물리 삭제 대신 초안 상태만 변경한다. 실행 상태 변경은 운영 명령 경로에서 별도로 관리한다.
GRANT SELECT,INSERT ON operational_override TO "${jagRuntimeRole}";
GRANT UPDATE(state,revision) ON operational_override TO "${jagRuntimeRole}";

-- 계획 점검은 관리 메뉴의 시스템 결정이다. 환경과 대상·검증 근거가 없는 다른 OPERATION에는 이 예외를 적용하지 않는다.
ALTER TABLE approval_request DROP CONSTRAINT approval_decider,
    ADD CONSTRAINT approval_decider CHECK (
        status NOT IN ('APPROVED','APPLIED') OR (decided_at IS NOT NULL AND submitted_at IS NOT NULL AND (
            approver IS NOT NULL OR
            (kind='CONFIG' AND requested_payload @> '{"decisionBy":"SYSTEM"}'
                AND requested_payload ? 'deploymentId' AND validation_digest IS NOT NULL) OR
            (kind='OPERATION' AND requested_payload @> '{"decisionBy":"SYSTEM","operation":"MAINTENANCE"}'
                AND requested_payload ?& ARRAY['controlGroup','generation','revision','targets','environment']
                AND (requested_payload->>'controlGroup'=target_ref) IS TRUE
                AND (requested_payload->>'environment'=environment) IS TRUE
                AND (jsonb_typeof(requested_payload->'targets')='array') IS TRUE
                AND validated_at IS NOT NULL AND validation_digest IS NOT NULL
                AND octet_length(validation_digest)=32 AND octet_length(digest)=32
                AND digest=sha256(convert_to(requested_payload::text,'UTF8')))
        )));
