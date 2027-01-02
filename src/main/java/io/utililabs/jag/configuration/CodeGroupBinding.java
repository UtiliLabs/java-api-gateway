package io.utililabs.jag.configuration;

import java.util.Arrays;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 프로그램의 상태 값과 1:1인 보호 코드 그룹이다. 모듈이 Bean으로 등록하면 적재할 때마다 DB의 코드와 대조한다.
 * 둘이 다르면 화면이 상태를 잘못 표시하거나 저장할 수 없는 값을 고르게 되므로 그 구성을 적용하지 않는다.
 */
public record CodeGroupBinding(String group, Set<String> codes) {
    /** 그룹과 코드는 비울 수 없다. */
    public CodeGroupBinding {
        Objects.requireNonNull(group);
        codes = Set.copyOf(codes);
    }

    /** 열거형의 상수 이름이 그대로 코드인 그룹이다. */
    public static CodeGroupBinding of(String group, Class<? extends Enum<?>> type) {
        return new CodeGroupBinding(group, Arrays.stream(type.getEnumConstants()).map(value -> java.util.Objects.requireNonNull(value).name()).collect(Collectors.toSet()));
    }
}
