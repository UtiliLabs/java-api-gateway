package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import org.jspecify.annotations.Nullable;
import java.util.Objects;

/**
 * 설정 하나의 등록·수정·삭제 요청이다. 내용은 소유 모듈이 입력 검증을 끝낸 값이다.
 *
 * @param revision 화면이 본 변경 번호. 등록이면 null이다. 저장된 최신 번호와 다르면 덮어쓰지 않는다
 * @param document 새 내용. 삭제면 null이다
 * @param secret 암호화한 비밀. 비밀이 없는 설정이면 null이다
 */
public record ConfigurationChange<T extends ConfigurationDocument>(ConfigurationType<T> type, String code, Long revision,
                                                                  @Nullable T document, byte[] secret) {
    /** 삭제는 기존 대상에만 할 수 있다. */
    public ConfigurationChange {
        Objects.requireNonNull(type);
        secret=secret==null?null:secret.clone();
        Objects.requireNonNull(code);
        if (revision == null && document == null) {
            throw new IllegalArgumentException("삭제할 대상의 변경 번호가 필요합니다.");
        }
    }

    /** 검증한 보호 값이 저장 전에 바뀌지 않게 한다. */
    @Override public byte[] secret() { return secret==null?null:secret.clone(); }

    /** 등록·수정 경로에서 삭제 요청을 저장하기 전에 차단한다. */
    public @NonNull T requiredDocument() {
        return Objects.requireNonNull(document,"등록·수정할 설정이 없습니다.");
    }

    /** 새로 등록한다. 같은 업무 ID가 있으면 저장할 때 거절된다. */
    public static <T extends ConfigurationDocument> ConfigurationChange<T> create(ConfigurationType<T> type, String code,
                                                                                 T document) {
        return new ConfigurationChange<>(type, code, null, document, null);
    }

    /** 조회한 변경 번호 위에 새 내용을 저장한다. */
    public static <T extends ConfigurationDocument> ConfigurationChange<T> edit(ConfigurationType<T> type, String code,
                                                                               long revision, T document) {
        return new ConfigurationChange<>(type, code, revision, document, null);
    }

    /** 사용 중지가 적용된 설정을 폐기한다. 업무 ID와 과거 버전은 남고 다시 쓸 수 없다. */
    public static <T extends ConfigurationDocument> ConfigurationChange<T> retire(ConfigurationType<T> type, String code,
                                                                                 long revision) {
        return new ConfigurationChange<>(type, code, revision, null, null);
    }

    /** 암호화한 비밀을 함께 저장한다. */
    public ConfigurationChange<T> protectedBy(byte[] ciphertext) {
        return new ConfigurationChange<>(type, code, revision, document, ciphertext);
    }
}
