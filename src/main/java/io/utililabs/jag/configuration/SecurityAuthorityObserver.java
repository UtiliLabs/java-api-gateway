package io.utililabs.jag.configuration;

/**
 * 관리 노드가 즉시 검사하는 보안 권위의 확인 기록을 남긴다.
 * 기록을 기다리지 않고 요청 때마다 권위 저장소에서 인가한다. 설정 배포와 같은 주기를 쓰되 상태를 공유하지 않는다.
 */
@FunctionalInterface
public interface SecurityAuthorityObserver {
    /** 대조 스레드에서 현재 기동에 대해서만 기록한다. 실패하면 다음 대조 때 재확인한다. */
    void observe(NodeIdentity node);

    /** 알림 연결이 끊기면 거래용 판정을 즉시 무효화한다. 요청별 DB 확인 방식에는 남은 상태가 없다. */
    default void disconnected() {}

}
