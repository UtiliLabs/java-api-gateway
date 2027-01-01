package io.utililabs.jag.configuration.deployment;

/** 적용 작업에서 인스턴스 하나의 상태다. 공통 코드 SYNC와 1:1이다. */
public enum NodeResult {
    /** 준비를 요청했다. */
    PENDING,
    /** 준비를 마치고 전환을 기다린다. */
    RUNNING,
    /** 새 버전으로 전환했다. */
    SUCCESS,
    /** 준비하거나 전환하지 못했다. */
    FAILED,
    /** 정한 시간 안에 답하지 않았다. */
    TIMEOUT,
    /** 결과를 알 수 없다. */
    UNKNOWN
}
