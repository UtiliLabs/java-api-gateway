package io.utililabs.jag.configuration;

import java.util.Objects;

/**
 * 다른 설정을 가리키는 참조 하나다. 대상은 업무 ID로 적고 저장할 때 내부 식별자로 바꾼다.
 *
 * @param relation 참조의 뜻(SRC, TGT, TIMEOUT 등). 한 버전 안에서 relation과 slot의 조합은 하나뿐이다
 * @param slot 같은 뜻의 참조가 여럿일 때 구별하는 자리. 하나뿐이면 빈 문자열이다
 * @param kind 대상 설정의 종류
 * @param code 대상의 업무 ID
 * @param detail 대상 안의 세부 단위(Adapter의 통신 설정 키). 전체를 가리키면 null이다
 */
public record ConfigurationLink(String relation, String slot, ConfigurationKind kind, String code, String detail) {
    /** 대상과 뜻은 필수다. */
    public ConfigurationLink {
        Objects.requireNonNull(relation);
        Objects.requireNonNull(slot);
        Objects.requireNonNull(kind);
        Objects.requireNonNull(code);
    }

    /** 자리 구분과 세부 단위가 없는 참조를 만든다. */
    public static ConfigurationLink to(String relation, ConfigurationKind kind, String code) {
        return new ConfigurationLink(relation, "", kind, code, null);
    }
}
