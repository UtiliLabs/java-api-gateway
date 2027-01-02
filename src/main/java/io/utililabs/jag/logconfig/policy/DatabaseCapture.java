package io.utililabs.jag.logconfig.policy;

import java.util.Objects;

/** 방향별 상세 수집 설정이다. 최소 거래 이력은 이 설정과 무관하다. */
public record DatabaseCapture(Mode requestMode,Mode responseMode,Capture requestCapture,Capture responseCapture) {
    /** 선택 상세의 보호 방식이다. */
    public enum Mode { OFF, PLAIN, ENCRYPTED }
    /** 비밀정보를 제외한 뒤 수집이 허용되는 부분이다. */
    public enum Capture { NONE, HEADER, BODY, HEADER_BODY }

    /** 설정 누락을 수집 허용으로 해석하지 않는다. */
    public DatabaseCapture {
        Objects.requireNonNull(requestMode);
        Objects.requireNonNull(responseMode);
        Objects.requireNonNull(requestCapture);
        Objects.requireNonNull(responseCapture);
    }

    /** 허용된 방향에만 환경의 최소 보호 방식을 적용한다. 설정 원본은 유지한다. */
    public DatabaseCapture effective(Mode common) {
        var request=resolve(Objects.requireNonNull(common),requestMode,requestCapture);
        var response=resolve(common,responseMode,responseCapture);
        return new DatabaseCapture(request,response,request==Mode.OFF ? Capture.NONE : requestCapture,
                response==Mode.OFF ? Capture.NONE : responseCapture);
    }

    private static Mode resolve(Mode common,Mode selected,Capture capture) {
        if (common==Mode.OFF || selected==Mode.OFF || capture==Capture.NONE) return Mode.OFF;
        return common==Mode.ENCRYPTED ? common : selected;
    }
}
