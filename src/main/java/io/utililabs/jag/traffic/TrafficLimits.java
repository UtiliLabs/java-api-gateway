package io.utililabs.jag.traffic;

import java.time.DateTimeException;
import java.time.ZoneId;

/** 허가 전 검사할 독립 한도다. 요청 비용은 지속 한도와 할당량에만 쓰며 송신 시도는 매번 한 건이다. */
public record TrafficLimits(int rate,int periodMs,int burst,int cost,Integer rollingSecond,Integer rollingMinute,
                            Long daily,Long monthly,String zone,int concurrency,Overflow overflow,
                            Integer queue,Integer waitMs,long requestBytes,long responseBytes,int headerBytes,
                            int headerCount,Recovery recovery) {
    /** 대기하지 않는 정책에는 대기열과 대기 시간이 없다. */
    public enum Overflow { WAIT, REJECT }

    /** 임계값은 사용률 백분율이며 회복·경고 간격으로 경계에서 반복 전환되는 것을 막는다. */
    public record Recovery(int recover,int warning,int danger,int consecutive,int minSamples,int cooldownMs,
                           boolean trustTargetQueue) {
        public Recovery {
            if (recover<0 || recover>=warning || warning>=danger || danger>100)
                throw new IllegalArgumentException("회복률 < 경고율 < 위험률 순으로 0~100% 안에서 지정하세요.");
            if (consecutive<1 || minSamples<1 || cooldownMs<1)
                throw new IllegalArgumentException("연속 관측 수·최소 표본·회복 대기 시간은 양수여야 합니다.");
        }
    }

    /** 기간은 초당 또는 분당으로 정의된 계약을 밀리초로 저장한다. 선택 한도는 빈 값만 해제다. */
    public TrafficLimits {
        if ((periodMs!=1000 && periodMs!=60000) || rate<1 || cost<1 || burst<cost)
            throw new IllegalArgumentException("초당 또는 분당 양의 Rate와 비용 이상인 Burst를 입력하세요.");
        if (rollingSecond!=null && rollingSecond<1 || rollingMinute!=null && rollingMinute<1)
            throw new IllegalArgumentException("엄격 상한은 1건 이상을 지정하거나 비우세요.");
        if (daily!=null && daily<cost || monthly!=null && monthly<cost)
            throw new IllegalArgumentException("할당량은 한 번의 호출 비용 이상이어야 합니다.");
        if ((daily!=null || monthly!=null)!=(zone!=null))
            throw new IllegalArgumentException("일·월 할당량을 사용할 때만 기준 시간대를 지정하세요.");
        if (zone!=null) {
            try { ZoneId.of(zone); }
            catch (DateTimeException invalid) { throw new IllegalArgumentException("할당량의 기준 시간대를 확인하세요.",invalid); }
        }
        // JSON 숫자가 브라우저와 관리 파일을 왕복할 때 반올림되면 한도 변경으로 이어진다.
        long exact=9_007_199_254_740_991L;
        if (daily!=null && daily>exact || monthly!=null && monthly>exact || requestBytes>exact || responseBytes>exact)
            throw new IllegalArgumentException("할당량과 전문 크기는 화면에서 정확하게 표현 가능한 정수 범위로 입력하세요.");
        if (concurrency<1 || requestBytes<1 || responseBytes<1 || headerBytes<1 || headerCount<1 || recovery==null)
            throw new IllegalArgumentException("동시 처리·전문 크기·헤더 한도와 회복 기준을 확인하세요.");
        if (overflow==null || (overflow==Overflow.WAIT
                ? queue==null || waitMs==null || queue<1 || waitMs<1 : queue!=null || waitMs!=null))
            throw new IllegalArgumentException("대기 방식에만 대기열 크기와 대기 시간(ms)을 양수로 지정하세요.");
    }
}
