package io.utililabs.jag.oauth.internal.policy;

import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.oauth.OAuthPolicyDocument.*;
import java.util.Set;

/** 신규 양식에 주입하는 값이다. 기존 설정을 읽을 때 기본값으로 덮어쓰지 않는다. */
public record PolicyDefaults(FailureLimit failures,int seconds,int skew,int absolute,int idle) {
    private static final String GROUP="OAUTH_POLICY_DEFAULT";

    /** 키·단위와 숫자 범위를 실제 저장 모델과 동일하게 검증한다. */
    static PolicyDefaults read(CodeBook book) {
        if (!book.codes(GROUP).equals(Set.of("WINDOW","ATTEMPTS","LOCK","ACCESS","SKEW","ABSOLUTE","IDLE")))
            throw new IllegalArgumentException("인증 정책 기본값에 필요한 항목이 없습니다.");
        return new PolicyDefaults(new FailureLimit(number(book,"WINDOW"),number(book,"ATTEMPTS"),number(book,"LOCK")),
                number(book,"ACCESS"),number(book,"SKEW"),number(book,"ABSOLUTE"),number(book,"IDLE"));
    }

    /** 갱신 횟수는 운영자가 명시하며 기간 설정만 초기화한다. */
    public PolicyDefaults {
        Access.requireTime(seconds,skew);
        Refresh.requireTime(absolute,idle);
    }

    private static int number(CodeBook book,String key) { return Integer.parseInt(book.name(GROUP,key)); }
}
