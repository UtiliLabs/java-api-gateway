package io.utililabs.jag.configuration;

/**
 * 연결 풀·수신 포트처럼 설정이 바뀔 때 만들고 닫아야 하는 실행 자원의 확장점이다. 게이트웨이 역할에서만 등록한다.
 * 준비와 전환을 나누는 이유는 모든 인스턴스가 준비에 성공한 뒤에만 운영 버전을 바꾸기 위해서다.
 */
public interface SnapshotResource {
    /**
     * 다음 구성에 필요한 자원을 거래 처리 밖에서 준비한다. 지금 쓰는 자원은 건드리지 않는다.
     * 실패하면 스스로 만든 것을 정리하고 예외를 던진다. 운영자가 고칠 수 있는 원인은 {@link ConfigurationRejected}로 알린다.
     * 그 밖의 예외는 내용을 화면에 보이지 않고 인스턴스 로그에만 남긴다.
     */
    Prepared prepare(ConfigurationSnapshot current, ConfigurationSnapshot next) throws Exception;

    /** 준비한 자원은 전환·게시 후 회수하거나, 게시하지 않고 폐기한다. */
    interface Prepared {
        /** 새 자원으로 바꾸고 이전 자원은 처리 중인 거래가 끝난 뒤 닫는다. 이미 준비했으므로 실패하지 않아야 한다. */
        void activate();

        /** 새 구성을 게시한 직후에만 이전 세대의 신규 점유를 닫는다. 진행 중 거래는 계속 쓸 수 있다. */
        default void published() {}

        /** 적용하지 않기로 한 자원을 닫는다. */
        void discard();
    }
}
