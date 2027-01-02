package io.utililabs.jag.bootstrap.node;

import java.util.EnumSet;
import org.springframework.core.env.Environment;
import java.util.Set;
import java.util.stream.Collectors;

/** 설치 단위 기능 의존 그래프. 어댑터 조립, 권한 가드, 화면 선택지에서 같은 활성 집합을 사용한다. */
public enum FeatureModule {
    GATEWAY, TCP, KAFKA, RABBITMQ, JOB(Set.of("jobs", "schedules", "calendars", "executions")),
    FILE(JOB), JDBC(JOB), EDI(FILE);

    private final Set<FeatureModule> prerequisites;

    private final Set<String> menus;

    FeatureModule(FeatureModule... prerequisites) {
        this(Set.of(), prerequisites);
    }

    FeatureModule(Set<String> menus, FeatureModule... prerequisites) {
        this.menus = menus;
        this.prerequisites = Set.of(prerequisites);
    }

    /** 꺼진 모듈이 소유한 메뉴 ID다. 화면의 모듈 정의({@code feature-modules.ts})와 같은 목록을 유지한다. */
    public static Set<String> disabledMenus(Set<FeatureModule> enabled) {
        return EnumSet.allOf(FeatureModule.class).stream().filter(module -> !enabled.contains(module))
                .flatMap(module -> module.menus.stream()).collect(Collectors.toUnmodifiableSet());
    }

    /** 설치 검사와 모든 실행 역할에서 같은 기본 모듈과 의존관계를 판정한다. */
    public static Set<FeatureModule> configured(Environment env) {
        return resolve(env.getProperty("jag.modules.enabled", "GATEWAY"), Set.of());
    }

    /** 잘못된 입력·필수 선행 누락을 조기에 차단한다. 이미 적용된 모듈은 선행을 포함해 보존한다. */
    public static Set<FeatureModule> resolve(String configured, Set<FeatureModule> active) {
        var result = EnumSet.of(GATEWAY);
        for (String value : configured.split(",", -1)) {
            result.add(valueOf(value.strip()));
        }
        for (FeatureModule module : result) {
            if (!result.containsAll(module.prerequisites)) {
                throw new IllegalArgumentException(module.name() + " 선행 모듈 누락");
            }
        }
        active.forEach(module -> module.include(result));
        return Set.copyOf(result);
    }

    private void include(Set<FeatureModule> enabled) {
        if (enabled.add(this)) {
            prerequisites.forEach(module -> module.include(enabled));
        }
    }
}
