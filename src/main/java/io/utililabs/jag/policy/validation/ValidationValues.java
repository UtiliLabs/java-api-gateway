package io.utililabs.jag.policy.validation;

/** 거래 한 건이 보유하는 추출 결과다. 검증 과정에서는 원문을 다시 읽거나 로그에 남기지 않는다. */
public interface ValidationValues {
    /** 선택된 값이 없으면 null이다. 식에 문자열을 전달할 때만 빈 값으로 치환한다. */
    String text(String item);

    /** 해당 위치의 문자셋 기준 바이트 길이다. 누락은 0, 표현할 수 없는 문자는 음수를 반환한다. */
    int byteLength(String item);
}
