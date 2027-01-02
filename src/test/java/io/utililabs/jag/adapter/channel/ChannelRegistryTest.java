package io.utililabs.jag.adapter.channel;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpTarget;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 이전 세대 점유·미변경 설정 재사용·준비 취소와 게시 후 지연 회수를 확인한다. */
class ChannelRegistryTest {
    private final UUID adapter = UUID.randomUUID();
    private final UUID endpoint = UUID.randomUUID();

    private ConfigurationSnapshot snapshot(int generation, int pool) {
        var server = new HttpClientChannel.Endpoint(endpoint, true, URI.create("https://example.invalid"), 1, 1);
        var client = new HttpClientChannel("OUT01", "송신", true, HttpClientChannel.Balance.ROUND_ROBIN,
                100, 200, 300, 50, pool, List.<HttpClientChannel.Endpoint>of(server));
        var doc = new AdapterDocument("업무", true, AdapterDocument.Protocol.HTTP, List.<AdapterDocument.Channel>of(client));
        var item = new ConfigurationItem<>(adapter, UUID.randomUUID(), generation, AdapterDocument.TYPE, "ADH-0001",
                doc, null, "test");
        return new ConfigurationSnapshot(Map.<UUID,ConfigurationItem<?>>of(adapter, item), Map.of()).released(UUID.randomUUID(), generation);
    }

    private ChannelRuntime<HttpTarget> lease(ChannelRegistry registry, ConfigurationSnapshot snapshot) {
        return registry.acquire(snapshot, snapshot.items().get(adapter).version(), "OUT01");
    }

    @Test
    void switchAndDrain() throws Exception {
        var old = mock(HttpTarget.class);
        var next = mock(HttpTarget.class);
        var aborted = mock(HttpTarget.class);
        var opened = new java.util.ArrayDeque<>(List.of(old, aborted, next));
        try (var registry = new ChannelRegistry(_ -> opened.remove())) {
            var first = snapshot(1, 4);
            var prepared = registry.prepare(ConfigurationSnapshot.EMPTY, first);
            prepared.activate();
            prepared.published();
            var inflight = lease(registry, first);
            var second = snapshot(2, 4);
            var same = registry.prepare(first, second);
            same.activate();
            var during = lease(registry, first);
            assertSame(old, during.resource());
            during.release();
            same.published();
            assertNull(lease(registry, first));
            var third = snapshot(3, 5);
            registry.prepare(second, third).discard();
            verify(aborted).close();
            var replacement = registry.prepare(second, third);
            replacement.activate();
            replacement.published();
            verify(old, never()).close();
            inflight.release();
            verify(old).close();
            var active = lease(registry, third);
            assertSame(next, active.resource());
            active.release();
        }
        verify(next).close();
    }
}
