package io.utililabs.jag.policy.communication;

/** 단계별 제한은 남은 전체 기한을 연장하지 않는다. 단위는 모두 밀리초다. */
public record TimeoutPolicy(String name,boolean enabled,boolean systemDefault,int leaseMs,int connectMs,
                            int tlsMs,int headerMs,int idleMs,int overallMs) implements CommunicationPolicy {
    /** 시스템 기본 정책은 참조가 없어도 중지할 수 없다. */
    public TimeoutPolicy {
        check(name,enabled,systemDefault);
        for (int duration:new int[]{leaseMs,connectMs,tlsMs,headerMs,idleMs}) {
            if (duration<1 || duration>overallMs)
                throw new IllegalArgumentException("단계별 제한은 1ms 이상, 전체 기한 이내로 지정하세요.");
        }
    }

    private static void check(String name,boolean enabled,boolean systemDefault) {
        CommunicationPolicy.checkName(name);
        if (systemDefault && !enabled) throw new IllegalArgumentException("기본 타임아웃은 중지할 수 없습니다.");
    }
}
