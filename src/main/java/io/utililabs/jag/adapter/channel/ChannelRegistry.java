package io.utililabs.jag.adapter.channel;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpTarget;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.SnapshotResource;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

/**
 * 동기화 스레드 한 개가 준비·게시·폐기를 담당한다. 요청은 구성 객체의 동일성을 확인해 세대가 다른 풀을 빌리지 않는다.
 * 게시 구간에만 두 세대를 함께 보이고 오래된 세대는 점유자만 보관한다.
 */
public final class ChannelRegistry implements SnapshotResource, AutoCloseable {
    private record Key(UUID adapterVersion, String channel) {}
    private record Owner(UUID adapterId, HttpClientChannel channel) {}
    private record Entry(Owner owner, ChannelRuntime<HttpTarget> runtime) {}
    private record Generation(ConfigurationSnapshot snapshot, Map<Key, Entry> clients) {
        void release() {
            clients.values().forEach(entry -> entry.runtime().release());
        }
    }
    private record Slots(Generation active, Generation previous) {}
    private static final Generation EMPTY = new Generation(ConfigurationSnapshot.EMPTY, Map.of());
    private final Function<HttpClientChannel, HttpTarget> open;
    private volatile Slots slots = new Slots(EMPTY, EMPTY);

    /** 풀 생성기는 설정 준비 과정에서만 호출한다. */
    public ChannelRegistry(Function<HttpClientChannel, HttpTarget> open) {
        this.open = open;
    }

    /** 준비 실패 시 재사용한 풀의 추가 참조와 새 풀을 모두 반환한다. */
    @Override
    public Prepared prepare(ConfigurationSnapshot current, ConfigurationSnapshot next) {
        var old = slots.active();
        if (old.snapshot() != current) throw new IllegalStateException("통신 설정 세대가 일치하지 않습니다.");
        var reusable = new HashMap<Owner, ChannelRuntime<HttpTarget>>();
        old.clients().values().forEach(e -> reusable.put(e.owner(), e.runtime()));
        var clients = new HashMap<Key, Entry>();
        try {
            for (var adapter : next.all(AdapterDocument.TYPE)) {
                if (!adapter.document().enabled()) continue;
                for (var channel : adapter.document().channels()) {
                    if (!(channel instanceof HttpClientChannel client) || !client.enabled()) continue;
                    var owner = new Owner(adapter.id(), client);
                    var runtime = reusable.get(owner);
                    if (runtime == null) runtime = new ChannelRuntime<>(open.apply(client));
                    else if (!runtime.retain()) throw new IllegalStateException("종료된 풀은 다시 사용할 수 없습니다.");
                    clients.put(new Key(adapter.version(), client.key()), new Entry(owner, runtime));
                }
            }
            return new Transition(old, new Generation(next, Map.copyOf(clients)));
        } catch (RuntimeException | Error failure) {
            clients.values().forEach(entry -> entry.runtime().release());
            throw failure;
        }
    }

    /** 구성 조회 직후 해당 세대만 점유한다. 이미 회수된 요청은 송신하지 않는다. */
    public ChannelRuntime<HttpTarget> acquire(ConfigurationSnapshot snapshot, UUID version, String channel) {
        Slots current = slots;
        var owner = current.active().snapshot() == snapshot ? current.active() : current.previous();
        if (owner.snapshot() != snapshot) return null;
        var entry = owner.clients().get(new Key(version, channel));
        if (entry == null || !entry.runtime().retain()) return null;
        return entry.runtime();
    }

    /** 동기화가 종료된 뒤 호출한다. 진행 중 거래의 참조는 거래 종료 경계에서 돌려준다. */
    @Override
    public void close() {
        var current = slots;
        slots = new Slots(EMPTY, EMPTY);
        current.active().release();
        current.previous().release();
    }

    /** 준비한 설정 하나의 소유권을 동기화 순서에 맞춰 이전한다. */
    private final class Transition implements Prepared {
        private final Generation old;
        private final Generation next;

        Transition(Generation old, Generation next) {
            this.old = old;
            this.next = next;
        }

        @Override
        public void activate() {
            slots = new Slots(next, old);
        }

        @Override
        public void published() {
            slots = new Slots(next, EMPTY);
            old.release();
        }

        @Override
        public void discard() {
            next.release();
        }
    }
}
