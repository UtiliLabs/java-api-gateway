-- 새 서버에는 충돌 없는 기본 코드를 부여한다. 서버 이름은 잘라 쓰지 않으며 기존 업무 식별자는 유지한다.
-- 표시 거래 ID의 서버 구간은 항상 6자다. 6자리 16진수 공간은 자동 부여 전용이다.
CREATE SEQUENCE node_tx_serial MAXVALUE 16777215 NO CYCLE;
ALTER TABLE node_instance ADD COLUMN tx_code varchar(6);
WITH names AS (
  SELECT node_id,upper(node_name) AS name,count(*) OVER (PARTITION BY upper(node_name)) AS uses
    FROM node_instance
)
UPDATE node_instance n SET tx_code = CASE
    WHEN names.uses=1 AND names.name ~ '^[A-Z0-9_-]{6}$' AND names.name !~ '^[A-F0-9]{6}$' THEN names.name
    ELSE upper(lpad(to_hex(nextval('node_tx_serial')),6,'0')) END
  FROM names WHERE names.node_id=n.node_id;
ALTER TABLE node_instance ALTER COLUMN tx_code SET NOT NULL,
    ADD CONSTRAINT node_tx_code_length CHECK (char_length(tx_code)=6), ADD UNIQUE(tx_code);
GRANT USAGE ON SEQUENCE node_tx_serial TO "${jagRuntimeRole}";

CREATE SEQUENCE node_gid_serial MAXVALUE 9999999 NO CYCLE;
ALTER TABLE node_instance
  ADD COLUMN gid_code varchar(32),
  ADD COLUMN gid_format varchar(256) NOT NULL DEFAULT '{yyyyMMddHHmmssSSS}{CODE}{SEQ:5}',
  ADD COLUMN gid_revision bigint NOT NULL DEFAULT 1 CHECK (gid_revision > 0),
  ADD COLUMN gid_applied bigint;
UPDATE node_instance SET gid_code='JAG'||lpad(nextval('node_gid_serial')::text,7,'0');
ALTER TABLE node_instance ALTER COLUMN gid_code SET NOT NULL;

-- 이전 발급 코드도 다른 노드에 넘기지 않는다. 동시 등록은 PK에서 직렬화한다.
CREATE TABLE node_gid_code (
  code varchar(32) PRIMARY KEY CHECK (code ~ '^[A-Z0-9]{1,32}$'),
  node_id uuid NOT NULL REFERENCES node_instance(node_id) DEFERRABLE INITIALLY DEFERRED,
  UNIQUE (code,node_id)
);
INSERT INTO node_gid_code SELECT gid_code,node_id FROM node_instance;
ALTER TABLE node_instance ADD CONSTRAINT node_gid_owner FOREIGN KEY (gid_code,node_id)
  REFERENCES node_gid_code(code,node_id);

-- 운영자가 미래 자동 번호를 먼저 썼다면 다음 번호를 사용한다. 재기동 시에는 새로 배정하지 않는다.
CREATE FUNCTION allocate_node_gid() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF upper(NEW.node_name) ~ '^[A-Z0-9_-]{6}$' AND upper(NEW.node_name) !~ '^[A-F0-9]{6}$'
      AND NOT EXISTS (SELECT 1 FROM node_instance WHERE tx_code=upper(NEW.node_name)) THEN
    NEW.tx_code := upper(NEW.node_name);
  ELSE
    NEW.tx_code := upper(lpad(to_hex(nextval('node_tx_serial')),6,'0'));
  END IF;
  IF NEW.gid_code IS NULL THEN
    LOOP
      NEW.gid_code := 'JAG'||lpad(nextval('node_gid_serial')::text,7,'0');
      INSERT INTO node_gid_code(code,node_id) VALUES (NEW.gid_code,NEW.node_id) ON CONFLICT DO NOTHING;
      EXIT WHEN FOUND;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER node_gid_default BEFORE INSERT ON node_instance FOR EACH ROW EXECUTE FUNCTION allocate_node_gid();

-- 실행 계정은 예약을 조회·등록만 하며 과거 코드의 소유자를 바꿀 수 없다.
GRANT SELECT, INSERT ON node_gid_code TO "${jagRuntimeRole}";
GRANT USAGE ON SEQUENCE node_gid_serial TO "${jagRuntimeRole}";
