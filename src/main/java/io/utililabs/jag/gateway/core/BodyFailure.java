package io.utililabs.jag.gateway.core;

import java.io.IOException;

/** 본문 처리 실패 원인을 송수신 방향과 분리한다. 원문과 상대 주소를 예외에 담지 않는다. */
public final class BodyFailure extends IOException {
    @java.io.Serial private static final long serialVersionUID = 1L;
    /** 초과·길이 불일치·메모리 부족·제한 시각·취소를 구분해 종료 결과를 정한다. */
    public enum Reason { TOO_LARGE, TRUNCATED, CAPACITY, TIMEOUT, CANCELLED }

    private final Reason reason;

    BodyFailure(Reason reason) {
        super(reason.name());
        this.reason = reason;
    }

    /** 상태 코드와 기록 사유를 결정할 때 사용하는 오류 분류다. */
    public Reason reason() {
        return reason;
    }
}
