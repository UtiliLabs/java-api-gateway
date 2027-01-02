package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;

/**
 * 한 세대의 전체 설정과 모듈이 미리 계산한 결과다. 거래는 시작할 때 이 객체를 한 번 잡고 끝날 때까지 같은 것을 쓴다.
 * 만든 뒤에는 바뀌지 않으며 DB를 조회하지 않는다.
 */
public final class ConfigurationSnapshot {
    /** 아직 아무 설정도 적재하지 않은 상태다. 세대는 0이며 거래를 받을 수 없다. */
    public static final ConfigurationSnapshot EMPTY = new ConfigurationSnapshot(Map.of(), Map.of());

    private final UUID release;
    private final long generation;
    private final Map<UUID, ConfigurationItem<?>> items;
    private final Map<@NonNull ConfigurationKind, Map<String, ConfigurationItem<?>>> codes;
    private final Map<Class<?>, Object> parts;

    /** 구성 항목과 모듈별 계산 결과로 만든다. 계산 결과의 키는 값의 공개 타입이다. */
    public ConfigurationSnapshot(Map<UUID, ConfigurationItem<?>> items, Map<Class<?>, Object> parts) {
        this.release = null;
        this.generation = 0;
        this.items = Map.copyOf(items);
        this.codes = index(items.values());
        this.parts = Map.copyOf(parts);
    }

    private ConfigurationSnapshot(ConfigurationSnapshot source, UUID release, long generation) {
        this.release = Objects.requireNonNull(release);
        this.generation = generation;
        this.items = source.items;
        this.codes = source.codes;
        this.parts = source.parts;
    }

    private static Map<@NonNull ConfigurationKind, Map<String, ConfigurationItem<?>>> index(Collection<ConfigurationItem<?>> items) {
        var sorted = new EnumMap<@NonNull ConfigurationKind, Map<String, ConfigurationItem<?>>>(ConfigurationKind.class);
        for (var item : items) {
            sorted.computeIfAbsent(item.type().kind(), _ -> new TreeMap<>()).put(item.code(), item);
        }
        // 찾기는 해시로 하고 순회는 업무 ID 순서를 유지한다.
        sorted.replaceAll((_, values) -> Collections.unmodifiableMap(new LinkedHashMap<>(values)));
        return Collections.unmodifiableMap(sorted);
    }

    /** 같은 내용에 적용 버전 번호를 붙인다. 내용은 공유한다. */
    public ConfigurationSnapshot released(UUID id, long number) {
        return new ConfigurationSnapshot(this, id, number);
    }

    /** 이 구성의 내부 식별자다. 적용 버전이 정해지지 않은 후보면 null이다. */
    public UUID release() {
        return release;
    }

    /** 거래 기록에 남기는 설정 버전 번호다. */
    public long generation() {
        return generation;
    }

    /** 업무 ID로 찾는다. 대소문자를 구별한다. */
    public <T extends ConfigurationDocument> Optional<ConfigurationItem<T>> find(ConfigurationType<T> type, String code) {
        return Optional.ofNullable(cast(type, codes.getOrDefault(type.kind(), Map.of()).get(code)));
    }

    /** 종류와 업무 ID로 찾는다. 참조처럼 내용의 타입을 모를 때 쓴다. */
    public Optional<ConfigurationItem<?>> find(ConfigurationKind kind, String code) {
        return Optional.ofNullable(codes.getOrDefault(kind, Map.of()).get(code));
    }

    /** 내부 식별자로 찾는다. 없거나 종류가 다르면 비어 있다. */
    public <T extends ConfigurationDocument> Optional<ConfigurationItem<T>> find(ConfigurationType<T> type, UUID id) {
        var item = items.get(id);
        return item == null || item.type().kind() != type.kind() ? Optional.empty() : Optional.of(cast(type, item));
    }

    /** 한 종류의 모든 설정을 업무 ID 순서로 돌려준다. 사용 중지된 설정도 들어 있다. */
    public <T extends ConfigurationDocument> Collection<ConfigurationItem<T>> all(ConfigurationType<T> type) {
        @SuppressWarnings("unchecked")
        var values = (Collection<ConfigurationItem<T>>) (Collection<?>) codes.getOrDefault(type.kind(), Map.of()).values();
        return values;
    }

    /** 설정 타입을 소유하지 않은 모듈은 공통 참조 계약만 사용한다. */
    public Collection<ConfigurationItem<?>> all(ConfigurationKind kind) {
        return codes.getOrDefault(kind,Map.of()).values();
    }

    /** 전체 항목이다. 다음 구성을 만들 때 바뀌지 않은 항목을 다시 읽지 않으려고 쓴다. */
    public Map<UUID, ConfigurationItem<?>> items() {
        return items;
    }

    /** 모듈이 미리 계산한 결과다. 기동할 때 등록하지 않은 타입을 찾는 것은 조립 오류다. */
    public <V> V part(Class<V> type) {
        var value = parts.get(type);
        if (value == null) {
            throw new IllegalStateException("설정 계산 결과가 없습니다: " + type.getSimpleName());
        }
        return type.cast(value);
    }

    /** 이전 구성의 계산 결과를 다시 쓸 때 부른다. 처음 적재할 때는 비어 있다. */
    public <V> Optional<V> previous(Class<V> type) {
        return Optional.ofNullable(type.cast(parts.get(type)));
    }

    /** 종류가 같으면 내용 타입도 같다. 등록할 때 한 종류에 타입 하나만 허용하기 때문이다. */
    @SuppressWarnings("unchecked")
    private static <T extends ConfigurationDocument> ConfigurationItem<T> cast(ConfigurationType<T> type, ConfigurationItem<?> item) {
        return (ConfigurationItem<T>) item;
    }
}
