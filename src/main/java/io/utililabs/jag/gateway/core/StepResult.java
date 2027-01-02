package io.utililabs.jag.gateway.core;

import java.io.IOException;
import java.io.OutputStream;
import java.util.List;
import java.util.Map;

/** 응답 준비 결과다. 전송 작업은 실제 호출자 출력 스트림을 얻은 다음 한 번만 실행한다. */
public record StepResult(int status, Map<String, List<String>> headers, Body body) {
    /** 응답 본문이 없을 때도 0바이트 전송을 명시적으로 완료한다. */
    @FunctionalInterface
    public interface Body {
        /** 출력은 닫지 않는다. 연결 종료·크기 초과는 예외로 전달해 부분 전송으로 기록한다. */
        void writeTo(OutputStream output) throws IOException;
    }

    /** 외부 오류 문구·주소·입력값을 응답에 포함하지 않는 기본 거절이다. */
    public static StepResult reject(int status) {
        return new StepResult(status, Map.of("Cache-Control", List.of("no-store")), output -> {});
    }
}
