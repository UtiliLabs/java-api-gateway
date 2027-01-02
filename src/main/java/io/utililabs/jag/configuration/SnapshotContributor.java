package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;

/**
 * 설정을 거래 처리에 바로 쓸 형태(경로 색인, 컴파일한 규칙, 코드표)로 미리 계산하는 모듈의 확장점이다.
 * 계산만 하고 연결·스레드·파일을 만들지 않는다. 저장 검증을 위해 관리 노드에서도 실행되고 결과가 버려질 수 있다.
 *
 * @param <V> 계산 결과의 타입. 불변이어야 하며 제품 안에서 하나의 확장점만 이 타입을 만든다
 */
public interface SnapshotContributor<V> {
    /** 결과를 찾을 때 쓰는 타입이다. */
    Class<@NonNull V> part();

    /** 후보로 결과를 계산한다. 잘못된 설정은 {@link SnapshotDraft#reject}로 알리고 나머지 계산을 이어 간다. */
    V contribute(SnapshotDraft draft);
}
