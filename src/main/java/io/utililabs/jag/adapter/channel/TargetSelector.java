package io.utililabs.jag.adapter.channel;

import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpClientChannel.Endpoint;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Predicate;

/** 하나의 송신 통신 설정 안에서만 순서를 공유한다. 장애 제외 대상은 번호 계산에도 포함하지 않는다. */
public final class TargetSelector {
    private final List<Endpoint> servers;
    private final HttpClientChannel.Balance balance;
    private final AtomicLong counter = new AtomicLong();

    /** 후보 준비 시 사용 중인 서버만 우선순위 순서로 고정한다. */
    public TargetSelector(HttpClientChannel channel) {
        servers = channel.endpoints().stream().filter(value -> value.enabled())
                .sorted(Comparator.comparingInt(value -> value.priority())).toList();
        balance = channel.balance();
    }

    /** 요청 한 건 안에서 가용 상태를 한 번만 읽고, 가용 서버가 없으면 null로 알린다. */
    public Endpoint select(Predicate<Endpoint> available) {
        long total = 0;
        int mask = 0;
        for (int i = 0; i < servers.size(); i++) {
            var server = servers.get(i);
            if (!available.test(server)) continue;
            if (balance == HttpClientChannel.Balance.FAILOVER) return server;
            mask |= 1 << i;
            total += server.weight();
        }
        if (total == 0) return null;
        long position = Math.floorMod(counter.getAndIncrement(), total);
        for (int i = 0; i < servers.size(); i++) {
            if ((mask & (1 << i)) == 0) continue;
            var server = servers.get(i);
            position -= server.weight();
            if (position < 0) return server;
        }
        throw new IllegalStateException("대상 서버 가중치 불일치");
    }
}
