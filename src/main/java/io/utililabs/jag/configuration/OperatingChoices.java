package io.utililabs.jag.configuration;

import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 설치 환경에서 선택한 운영 방식이다. 기능 허용과 사용자별 행위 권한은 각각 확인한다.
 * 운영 명령은 권위 트랜잭션에서 읽고, 거래 실행기는 배경 대조로 반영한 불변 값만 사용한다.
 */
public record OperatingChoices(long revision, boolean realTest, boolean immediateApproval, boolean sharedRestart,
                               boolean blockNode) {
    /** 한 설치의 운영 선택 저장 키다. */
    public static final String KEY = "operations.choices";

    /** 저장된 값이 하나라도 없거나 잘못된 경우 임의의 허용 정책으로 대체하지 않는다. */
    public static OperatingChoices read(JdbcClient db) {
        return db.sql("""
                SELECT version, safe_value->>'realTest', safe_value->>'immediateApproval',
                       safe_value->>'sharedRestart', safe_value->>'blockNode'
                  FROM system_setting
                 WHERE setting_key=:key AND value_type='JSON'
                   AND jsonb_typeof(safe_value->'realTest')='boolean'
                   AND jsonb_typeof(safe_value->'immediateApproval')='boolean'
                   AND jsonb_typeof(safe_value->'sharedRestart')='boolean'
                   AND jsonb_typeof(safe_value->'blockNode')='boolean'
                """).param("key", KEY).query((rs, _) -> new OperatingChoices(rs.getLong(1),
                        rs.getBoolean(2), rs.getBoolean(3), rs.getBoolean(4), rs.getBoolean(5))).single();
    }
}
