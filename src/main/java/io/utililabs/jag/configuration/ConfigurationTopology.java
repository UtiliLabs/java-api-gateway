package io.utililabs.jag.configuration;

import java.util.List;
import java.util.stream.Stream;

/** 업무 간 참조를 검사할 때 주소·인증정보·전송 구현을 꺼내지 않는 읽기 전용 계약이다. */
public final class ConfigurationTopology {
    private ConfigurationTopology() {}

    /** 거래에 저장한 Adapter 내부의 통신 설정 키다. */
    public interface Link {
        /** Adapter 업무 ID다. */
        String adapter();
        /** Adapter 내에서 고유한 설정 키다. */
        String channel();
    }

    /** 거래의 수신 경로와 최종 송신 경로를 구분한다. */
    public interface Trade extends ConfigurationDocument {
        /** 현재 버전의 수신 경로다. */
        List<? extends Link> sources();

        /** 지정한 Adapter에서 수신하는 거래인지 판정한다. */
        default boolean receivesFrom(String id) {
            for (Link source:sources()) if (java.util.Objects.requireNonNull(source).adapter().equals(id)) return true;
            return false;
        }
        /** 현재 버전의 송신 경로다. */
        Link target();
    }

    /** 일시 중지 중에도 통신 설정과 참조는 유지한다. */
    public interface Adapter extends ConfigurationDocument {
        /** 등록된 모든 방향의 통신 설정이다. */
        List<? extends Channel> channels();

        /** 소유 모듈이 확정한 방향별 설정을 참조 계약으로 읽는다. */
        default Stream<Channel> channelStream() { return channels().stream().<Channel>map(java.util.Objects::requireNonNull); }
    }

    /** 방향별 설정의 공통 식별 정보다. */
    public interface Channel {
        /** 해당 Adapter에서만 고유하다. */
        String key();
        /** 선택기에 표시하는 이름이다. */
        String name();
        /** Adapter 전체 사용과 독립적인 채널 자체의 사용 여부다. */
        boolean enabled();
    }

    /** HTTP 송신용 연결만 Health 및 Callback에 선택할 수 있다. */
    public interface HttpSender extends Channel {}
    /** HTTP 수신 경로에만 수신 제한을 적용한다. */
    public interface HttpReceiver extends Channel {}

    /** 실제 전송 설정 타입이 관리 문서 계약과 다르면 잘못된 구성을 적용하지 않는다. */
    public static Adapter adapter(ConfigurationItem<?> item) {
        if (item.document() instanceof Adapter adapter) return adapter;
        throw new IllegalArgumentException("통신 설정을 확인하세요.");
    }

    /** 거래 코드를 다른 종류의 설정 ID와 혼용하지 않는다. */
    public static Trade trade(ConfigurationItem<?> item) {
        if (item.document() instanceof Trade trade) return trade;
        throw new IllegalArgumentException("거래 설정을 확인하세요.");
    }
}
