-- 복구가 불가능하다고 확인한 연속 구간만 보존한다. 지연 재전달·보류 건은 유실로 만들지 않는다.
CREATE TABLE journal_gap (
    node_id uuid NOT NULL REFERENCES node_instance,
    boot_id uuid NOT NULL,
    from_seq bigint NOT NULL CHECK (from_seq > 0),
    to_seq bigint NOT NULL CHECK (to_seq >= from_seq),
    reason varchar NOT NULL CHECK (reason IN ('CORRUPTED','STORAGE_LOST')),
    detected_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    resolved_by uuid REFERENCES admin_user,
    PRIMARY KEY (node_id, boot_id, from_seq)
);

-- 발생 원인과 구간을 덮어쓰지 않는다. 대조를 마친 담당자만 추가한다.
GRANT SELECT, INSERT ON journal_gap TO "${jagRuntimeRole}";
GRANT UPDATE (resolved_by) ON journal_gap TO "${jagRuntimeRole}";
