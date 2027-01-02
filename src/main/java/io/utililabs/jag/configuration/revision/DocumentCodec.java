package io.utililabs.jag.configuration.revision;

import org.jspecify.annotations.NonNull;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.Optional;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationType;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * 등록된 설정 종류의 내용을 JSON과 바꾼다. 모르는 칸이나 더 새로운 형식은 읽지 않는다.
 * 일부를 무시하고 적용하면 인스턴스마다 다르게 동작하기 때문이다.
 */
public final class DocumentCodec {
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).build();
    private final Map<@NonNull ConfigurationKind, ConfigurationType<?>> types;

    /** 한 종류를 두 번 등록하면 기동을 멈춘다. */
    public DocumentCodec(Collection<ConfigurationType<?>> types) {
        var registered = new EnumMap<@NonNull ConfigurationKind, ConfigurationType<?>>(ConfigurationKind.class);
        for (var type : types) {
            if (registered.put(type.kind(), type) != null) {
                throw new IllegalStateException("설정 종류가 두 번 등록되었습니다: " + type.kind());
            }
        }
        this.types = Collections.unmodifiableMap(registered);
    }

    /** 이 제품 버전이 아는 종류의 정의다. */
    public Optional<ConfigurationType<?>> type(ConfigurationKind kind) {
        return Optional.ofNullable(types.get(kind));
    }

    /** 등록된 모든 종류다. */
    public Collection<ConfigurationType<?>> types() {
        return types.values();
    }

    /** 저장할 JSON으로 바꾼다. */
    public String write(ConfigurationDocument document) {
        return JSON.writeValueAsString(document);
    }

    /** 저장된 JSON을 읽는다. 형식 버전이 이 제품보다 새로우면 거절한다. */
    public <T extends ConfigurationDocument> T read(ConfigurationType<T> type, int schema, String json) {
        if (schema > type.schema()) {
            throw new IllegalArgumentException("이 프로그램보다 새로운 형식의 설정입니다.");
        }
        return JSON.readValue(json, type.document());
    }
}
