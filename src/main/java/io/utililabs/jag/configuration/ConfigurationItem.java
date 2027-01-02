package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import java.util.Objects;
import java.util.UUID;

/**
 * 구성에 들어 있는 설정 하나의 확정된 버전이다. 만든 뒤에는 바뀌지 않으므로 여러 스레드가 함께 읽는다.
 *
 * @param id 설정의 내부 식별자. 버전이 바뀌어도 같다
 * @param version 이 버전의 내부 식별자
 * @param revision 화면에 보이는 변경 번호
 * @param code 업무 ID
 * @param secret 암호화된 비밀. 없으면 null이다. 복호화는 소유 모듈이 맡는다
 * @param digest 종류·형식·내용·비밀로 계산한 SHA-256 16진수
 */
public record ConfigurationItem<T extends ConfigurationDocument>(UUID id, UUID version, long revision,
                                                                ConfigurationType<T> type, String code, T document,
                                                                byte[] secret, String digest) {
    /** 비밀 배열은 밖에서 바꾸지 못하게 복사한다. */
    public ConfigurationItem {
        Objects.requireNonNull(id);
        Objects.requireNonNull(version);
        Objects.requireNonNull(type);
        Objects.requireNonNull(code);
        Objects.requireNonNull(document);
        Objects.requireNonNull(digest);
        secret = secret == null ? null : secret.clone();
    }

    /** 생성 시 검사한 필수 문서는 모든 적재 경로에서 존재한다. */
    @Override public @NonNull T document() { return Objects.requireNonNull(document); }

    @Override
    public byte[] secret() {
        return secret == null ? null : secret.clone();
    }

    /** 오류와 로그에는 식별 값만 남긴다. 내용과 비밀은 넣지 않는다. */
    @Override
    public String toString() {
        return type.kind() + " " + code + " r" + revision;
    }
}
