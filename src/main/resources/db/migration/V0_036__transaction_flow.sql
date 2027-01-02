-- 통합 추적 ID는 gid 하나만 사용한다. 이전 이력은 출처를 추측해 덮어쓰지 않는다.
-- 같은 기관 ID로 여러 거래가 들어오므로 고유 제약을 두지 않는다.
-- 명시적 varchar 캐스트는 잘라낼 수 있다. 전환 전 실제 길이를 확인해 원본 보존을 우선한다.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM transaction_trace
              WHERE greatest(char_length(display_tx_id),char_length(external_tx_id),char_length(global_id))>100) THEN
    RAISE EXCEPTION '100자를 넘는 거래 식별자가 있습니다. 원본 보존과 데이터 전환 기준을 확인하세요.';
  END IF;
END;
$$;
ALTER TABLE transaction_trace RENAME COLUMN display_tx_id TO tid;
ALTER TABLE transaction_trace RENAME COLUMN external_tx_id TO eid;
ALTER TABLE transaction_trace RENAME COLUMN global_id TO gid;
ALTER TABLE transaction_trace
    ALTER COLUMN tid TYPE varchar(100),
    ALTER COLUMN eid TYPE varchar(100),
    ALTER COLUMN gid TYPE varchar(100);
CREATE INDEX trace_eid ON transaction_trace(environment,eid,received_at DESC,tx_id)
    WHERE eid IS NOT NULL;
COMMENT ON COLUMN transaction_trace.tid IS 'JAG가 발급한 거래 ID';
COMMENT ON COLUMN transaction_trace.eid IS '상대 시스템에서 받은 외부 거래 ID';
COMMENT ON COLUMN transaction_trace.gid IS '시스템 간 업무 흐름을 연결하는 글로벌 ID';

-- INFO는 SRC 추출 설정에서 연결한 선택 정보다. 값이 없으면 NULL이며 미선택 열은 화면·목록 엑셀에서 숨긴다.
ALTER TABLE transaction_trace
    ADD COLUMN info1 varchar(100),
    ADD COLUMN info2 varchar(100),
    ADD COLUMN info3 varchar(100),
    ADD COLUMN info4 varchar(100),
    ADD COLUMN info5 varchar(100),
    ADD COLUMN gid_source varchar(16),
    ADD CONSTRAINT trace_gid_source CHECK (gid_source IS NULL OR
        (gid_source IN ('SRC_HEADER','SRC_BODY','GENERATED','INHERITED')
         AND gid IS NOT NULL AND btrim(gid)<>''));
CREATE INDEX trace_gid ON transaction_trace(environment,gid,received_at DESC,tx_id)
    WHERE gid IS NOT NULL;

-- 기존 저널 복원은 출처가 없을 수 있다. 새 JAG 발급 번호에만 고정 길이를 검증한다.
ALTER TABLE transaction_trace ADD CONSTRAINT trace_generated_length
    CHECK (gid_source IS NULL OR id_source<>'INTERNAL' OR char_length(tid)=30);
