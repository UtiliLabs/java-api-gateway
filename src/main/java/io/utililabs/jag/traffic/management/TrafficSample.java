package io.utililabs.jag.traffic.management;

import io.utililabs.jag.traffic.TrafficLimits;
import io.utililabs.jag.traffic.TrafficDocument;
import java.util.List;

/** 빈 카운터와 가득 찬 버킷에서 같은 순간 도착한 요청을 계산한다. 요청 수만큼 작업·큐·거래를 만들지 않는다. */
public final class TrafficSample {
    private TrafficSample() {}

    /** 시험자에게 보이는 단건 정책과 지정한 공유 그룹만 비교한다. */
    public record Input(String trade,String client,int calls,int expectedAllowed,int expectedQueued) {}

    /** 대기는 허가와 구분하며 향후 타임아웃이나 성공으로 미리 계산하지 않는다. */
    public record Result(int allowed,int queued,int rejected,Integer rejectionStatus,boolean expected,
                         long generation,String digest) {}

    /** 모든 한도가 동시에 허용해야 하며 하나라도 대기를 허용하지 않으면 해당 상한을 넘겨 대기시키지 않는다. */
    static Result calculate(Input input,List<TrafficDocument> policies,long generation,String digest) {
        int allowed=input.calls();
        int accepted=input.calls();
        Integer status=null;
        for (var policy:policies) {
            var limit=policy.limits();
            int now=immediate(limit);
            allowed=Math.min(allowed,now);
            long capacity=(long)now+(limit.overflow()==TrafficLimits.Overflow.WAIT?limit.queue():0);
            if (capacity<accepted) {
                accepted=(int)capacity;
                status=switch (policy.scope()) {
                    case CLIENT,SUBJECT,API,SOURCE -> 429;
                    case GLOBAL,ADAPTER,CAPACITY_GROUP -> 503;
                };
            }
        }
        int queued=accepted-allowed;
        return new Result(allowed,queued,input.calls()-accepted,status,
                allowed==input.expectedAllowed() && queued==input.expectedQueued(),generation,digest);
    }

    // 현재 순간에는 충전된 Burst만 쓴다. 엄격 상한은 비용이 아닌 시도 건수로 비교한다.
    private static int immediate(TrafficLimits limit) {
        long now=Math.min(limit.burst()/limit.cost(),limit.concurrency());
        if (limit.rollingSecond()!=null) now=Math.min(now,limit.rollingSecond());
        if (limit.rollingMinute()!=null) now=Math.min(now,limit.rollingMinute());
        if (limit.daily()!=null) now=Math.min(now,limit.daily()/limit.cost());
        if (limit.monthly()!=null) now=Math.min(now,limit.monthly()/limit.cost());
        return (int)now;
    }
}
