package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.SafeFailure;
import java.util.regex.Pattern;

/** 사용자 지정 업무 ID의 공통 허용 범위다. 업무별 추천 접두사와 일련번호는 필수 조건이 아니다. */
public final class ConfigurationCode {
    private static final Pattern ALLOWED = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._:-]{1,63}");

    private ConfigurationCode() {}

    /** 코드 원문을 바꾸지 않으며 누락·공백·경로 문자와 길이 오류를 거절한다. */
    public static void require(String code) {
        if (code == null || !ALLOWED.matcher(code).matches()) {
            throw SafeFailure.invalid("code", "ID는 영문·숫자로 시작하고 영문·숫자·- _ . : 만 사용해 2~64자로 입력하세요.");
        }
    }
}
