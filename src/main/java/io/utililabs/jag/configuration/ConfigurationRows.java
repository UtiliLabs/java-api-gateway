package io.utililabs.jag.configuration;

/**
 * 설정 목록 SQL이 함께 쓰는 조인이다. 모든 메뉴가 같은 기준으로 최신 내용과 운영 중인 내용을 구별하게 한다.
 * 별칭은 {@code o} 설정 객체, {@code h} 가장 최근에 저장한 버전, {@code a} 운영 중인 버전이다.
 */
public final class ConfigurationRows {
    /** 바인딩 변수 {@code env}와 {@code kind}가 필요하다. 폐기한 설정은 나오지 않는다. */
    public static final String SOURCE = """
            config_object o
              JOIN LATERAL (SELECT * FROM config_version WHERE object_id = o.object_id ORDER BY revision DESC LIMIT 1) h ON true
              LEFT JOIN config_version a ON a.version_id = o.current_version_id
            """;
    /** 목록 조건의 공통 부분이다. */
    public static final String VISIBLE = "o.environment = :env AND o.object_type = :kind AND o.state <> 'RETIRED'";
    /** 최신 내용이 운영 중인지 알려 주는 식이다. */
    public static final String APPLIED = "h.version_id IS NOT DISTINCT FROM o.current_version_id";
    /** 마지막으로 바뀐 시각이다. */
    public static final String TOUCHED_AT = "COALESCE(o.updated_at, o.created_at)";

    private ConfigurationRows() {}

    /**
     * 운영 중인 다른 설정 가운데 이 설정을 가리키는 수를 세는 식이다.
     *
     * @param condition 세부 단위까지 좁히는 조건. 별칭 {@code r}이 참조 행이다. 전체를 세면 {@code true}
     */
    public static String uses(String condition) {
        return "(SELECT count(DISTINCT r.from_version_id) FROM config_reference r JOIN config_object u"
                + " ON u.current_version_id = r.from_version_id WHERE r.object_id = o.object_id AND " + condition + ")";
    }
}
