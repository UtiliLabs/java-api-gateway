package io.utililabs.jag.configuration;

import java.util.Objects;
import java.util.UUID;

/**
 * 등록을 마친 이 인스턴스의 식별 값이다.
 *
 * @param id 재기동해도 같은 내부 식별자
 * @param name 인스턴스 ID
 * @param boot 기동할 때마다 새로 만드는 값. 이전 기동이 남긴 보고를 걸러낸다
 * @param generation 기동 세대. 끝자리가 거래 ID에 들어간다
 */
public record NodeIdentity(UUID id, String name, UUID boot, int generation) {
    /** 모든 값이 정해진 뒤에만 만든다. */
    public NodeIdentity {
        Objects.requireNonNull(id);
        Objects.requireNonNull(name);
        Objects.requireNonNull(boot);
    }
}
