-- 거래 경로와 분리한 관측 이력이다. 한 행은 같은 대상·지표의 UTC 5분 블록이다.
-- 입력 계수는 수신 요청 수 또는 송신 시도·종결 건수다. 자원은 측정한 비율을 그대로 보관한다.
-- 확정된 블록만 삽입하고 같은 시각의 재전송은 기본 키로 중복 제거한다.
CREATE TABLE dashboard_observation (
    environment varchar NOT NULL,
    series_id uuid NOT NULL,
    metric varchar NOT NULL CHECK (metric IN ('RECEIVED','ATTEMPTED','COMPLETED','CPU','MEMORY','HEAP','DISK')),
    bucket_start timestamptz NOT NULL CHECK (isfinite(bucket_start) AND mod(extract(epoch FROM bucket_start),300)=0),
    generation bigint NOT NULL CHECK (generation >= 0),
    samples double precision[] NOT NULL,
    observed integer[] NOT NULL,
    expected integer[] NOT NULL,
    sealed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (environment,series_id,metric,bucket_start),
    CHECK (sealed_at >= bucket_start + interval '5 minutes'),
    CHECK (cardinality(samples) = 60),
    CHECK (array_dims(samples)=array_dims(observed) AND array_dims(samples)=array_dims(expected)),
    CHECK (array_ndims(samples)=1 AND array_lower(samples,1)=1),
    CHECK (array_position(expected,NULL) IS NULL AND array_position(observed,NULL) IS NULL),
    CHECK (0 <= ALL(observed) AND 0 <= ALL(expected) AND 0 <= ALL(samples)
           AND 'Infinity'::double precision > ALL(samples))
);
-- 만료 정리는 환경과 시간 순으로 소량씩 진행한다. 과거 관측값을 덮어쓰는 권한은 부여하지 않는다.
CREATE INDEX dashboard_observation_expiry ON dashboard_observation(environment,bucket_start);
GRANT SELECT,INSERT,DELETE ON dashboard_observation TO "${jagRuntimeRole}";
