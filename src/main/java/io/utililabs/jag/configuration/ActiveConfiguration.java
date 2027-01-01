package io.utililabs.jag.configuration;

/** 이 인스턴스가 지금 쓰는 설정이다. 거래 처리 경로는 이 타입만 사용하고 설정을 DB에서 조회하지 않는다. */
public interface ActiveConfiguration {
    /** 현재 구성이다. 거래마다 한 번만 부르고 결과를 거래가 끝날 때까지 쓴다. 적재 전에는 {@link ConfigurationSnapshot#EMPTY}다. */
    ConfigurationSnapshot current();
}
