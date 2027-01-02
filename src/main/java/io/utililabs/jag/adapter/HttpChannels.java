package io.utililabs.jag.adapter;

import io.utililabs.jag.adapter.channel.ChannelRegistry;
import io.utililabs.jag.adapter.http.HttpDeadlineWatch;
import io.utililabs.jag.adapter.http.HttpTargetSender;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.SnapshotResource;
import java.util.UUID;

/** 송신 자원을 준비하고 동일한 스냅샷에서만 빌려 주는 공개 경계다. 업무 노드마다 하나만 조립한다. */
public final class HttpChannels implements SnapshotResource, AutoCloseable {
    private final HttpDeadlineWatch timer;
    private final ChannelRegistry registry;

    /** 설치한 업무 Connector의 동시 연결 한도만큼 감시 예약을 허용한다. */
    public HttpChannels(int maxConnections) {
        timer = new HttpDeadlineWatch(maxConnections);
        registry = new ChannelRegistry(channel -> new HttpTargetSender(channel, timer));
    }

    @Override
    public Prepared prepare(ConfigurationSnapshot current, ConfigurationSnapshot next) {
        return registry.prepare(current, next);
    }

    /** 전환 직전에 읽은 구성의 자원이 이미 폐기됐다면 null이다. 다른 설정으로 임의 전송하지 않는다. */
    public Lease acquire(ConfigurationSnapshot snapshot, UUID adapterVersion, String channel) {
        var runtime = registry.acquire(snapshot, adapterVersion, channel);
        return runtime == null ? null : new Lease(runtime.resource(), runtime::release);
    }

    /** 해당 거래가 끝날 때까지 풀을 유지한다. 한 스레드가 소유하며 반복 반환해도 추가로 차감하지 않는다. */
    public static final class Lease implements AutoCloseable {
        private final HttpTarget target;
        private Runnable release;

        private Lease(HttpTarget target, Runnable release) {
            this.target = target;
            this.release = release;
        }

        /** 송신 시점에도 같은 세대의 풀만 돌려준다. */
        public HttpTarget target() {
            if (release == null) throw new IllegalStateException("이미 반환된 송신 설정입니다.");
            return target;
        }

        /** 최종 응답 전송 또는 취소가 끝난 뒤 호출한다. */
        @Override
        public void close() {
            if (release == null) return;
            release.run();
            release = null;
        }
    }

    /** 재배포·종료 때 풀과 타이머를 정리한다. */
    @Override
    public void close() {
        registry.close();
        timer.close();
    }
}
