package io.utililabs.jag.configuration;

import java.util.List;

/**
 * 설정 한 버전의 내용이다. 소유 모듈이 불변 record로 구현하고 JSON으로 그대로 저장한다.
 * 비밀 원문은 넣지 않는다. 비밀은 {@link ConfigurationChange}의 보호 값으로 따로 저장한다.
 */
public interface ConfigurationDocument {
    /** 목록·확인창·작업 이력에 보이는 이름이다. */
    String name();

    /** 사용 여부다. 저장만으로 바뀌지 않고 이 버전이 적용된 뒤에 효력이 생긴다. */
    boolean enabled();

    /** 운영본 또는 직전 후보와 비교해 상태 권한이 필요한지 판정한다. 하위 상태를 소유한 설정은 함께 검사한다. */
    default boolean requiresStatus(ConfigurationDocument before) {
        return before.enabled()!=enabled();
    }

    /** 이 설정의 관리 권한 없이 다른 업무에서 선택할 수 있는 참조 키인지 확인한다. 기본은 허용하지 않는다. */
    default boolean selectable(ConfigurationKind source,ConfigurationLink link) {
        return false;
    }

    /** 환경에 공통 기본값이 있을 때만 유효한 상속 관계다. 최초 설치에서 없을 수 있다. */
    default List<ConfigurationLink> inheritedLinks() { return List.of(); }

    /** 이 설정이 가리키는 다른 설정이다. 저장할 때 대상이 있는지 확인하고, 대상이 바뀌면 함께 다시 검증한다. */
    default List<ConfigurationLink> links() {
        return List.of();
    }
}
