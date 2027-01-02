package io.utililabs.jag.configuration;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 지금 적용된 공통 코드다. 화면의 선택 상자와 서버의 입력 검증이 같은 값을 쓴다.
 * 스냅샷에서 {@code part(CodeBook.class)}로 가져온다. 불변이므로 여러 스레드가 함께 읽는다.
 */
public final class CodeBook {
    private final Map<String, Group> groups;

    /** 그룹 ID마다 표시 순서대로 정렬된 코드로 만든다. */
    public CodeBook(Map<String, Group> groups) {
        this.groups = Collections.unmodifiableMap(new LinkedHashMap<>(groups));
    }

    /** 그룹 전체다. */
    public Map<String, Group> groups() {
        return groups;
    }

    /** 사용 중인 코드의 집합이다. 등록·수정 입력을 이 값으로 검증한다. 모르는 그룹이면 비어 있어 모든 값이 거절된다. */
    public Set<String> codes(String group) {
        var found = groups.get(group);
        return found == null ? Set.of() : found.active();
    }

    /** 코드의 표시 이름이다. 사용 중지된 코드도 과거 기록을 보이기 위해 이름을 돌려주고, 모르는 코드는 그대로 돌려준다. */
    public String name(String group, String code) {
        var found = groups.get(group);
        return found == null ? code : found.names().getOrDefault(code, code);
    }

    /** 한 그룹의 코드다. names는 사용 중지를 포함하고 active는 지금 고를 수 있는 코드만 담는다. */
    public record Group(List<Code> codes, Map<String, String> names, Set<String> active) {
        /** 표시 순서대로 받은 코드로 만든다. */
        public static Group of(List<Code> codes) {
            return new Group(List.copyOf(codes), codes.stream().collect(Collectors.toUnmodifiableMap(element -> element.code(), element -> element.name())),
                    codes.stream().filter(element -> element.enabled()).map(element -> element.code()).collect(Collectors.toUnmodifiableSet()));
        }
    }

    /** 코드 하나다. */
    public record Code(String code, String name, boolean enabled) {}
}
