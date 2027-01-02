package io.utililabs.jag.policy.communication;

/** 관측 집합이 최소 표본에 도달해야 실패와 느린 호출의 비율을 판정한다. */
public record CircuitPolicy(String name,boolean enabled,int windowCalls,int minCalls,int failurePercent,
                            int slowPercent,int slowMs,int openMs,int probeCalls) implements CommunicationPolicy {
    /** 비율은 백분율, 시간은 밀리초, 관측 창과 회복 탐색은 호출 횟수다. */
    public CircuitPolicy {
        CommunicationPolicy.checkName(name);
        if (minCalls<1 || minCalls>windowCalls || failurePercent<1 || failurePercent>100 || slowPercent<1
                || slowPercent>100 || slowMs<1 || openMs<1 || probeCalls<1)
            throw new IllegalArgumentException("관측 창·최소 표본·회복 횟수와 1~100% 임계값, 양수 시간을 확인하세요.");
    }
}
