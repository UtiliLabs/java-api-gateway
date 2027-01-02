package io.utililabs.jag.policy.communication;

/** 미송신이 확인된 안전한 실패에만 쓰는 재시도 정책이다. 결과 불명은 횟수와 무관하게 제외한다. */
public record RetryPolicy(String name,boolean enabled,int retries,Integer backoffMs,int deadlineMs)
        implements CommunicationPolicy {
    /** 비활성 횟수와 최초 대기 시간의 관계를 검증한다. */
    public RetryPolicy {
        CommunicationPolicy.checkName(name);
        requireSchedule(retries,backoffMs,deadlineMs);
    }

    static void requireSchedule(int retries,Integer backoffMs,int deadlineMs) {
        if (deadlineMs<1 || retries<0 || retries>5 || (retries==0?backoffMs!=null:
                backoffMs==null || backoffMs<100 || backoffMs>60000 || backoffMs>=deadlineMs))
            throw new IllegalArgumentException("재시도는 0~5회이며 사용 시 기한보다 짧은 100~60000ms 대기를 지정하세요.");
    }
}
