package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** 같은 거래가 두 경로로 연결되더라도 운영 중인 거래만 한 번 재검증하는지 확인한다. */
class CandidateGraphTest {
    private record Node(String name, boolean enabled, List<ConfigurationLink> links) implements ConfigurationDocument {}

    private static ConfigurationItem<@NonNull Node> item(@NonNull ConfigurationKind kind, String code, boolean enabled,
                                                 ConfigurationItem<?>... targets) {
        var type = new ConfigurationType<>(kind, "test", Node.class, 1, kind == ConfigurationKind.TRADE, true);
        var links = java.util.Arrays.stream(targets).<ConfigurationLink>map(target ->
                new ConfigurationLink("USES", target.code(), target.type().kind(), target.code(), null)).toList();
        return new ConfigurationItem<>(UUID.randomUUID(), UUID.randomUUID(), 1, type, code,
                new Node(code, enabled, links), null, "test");
    }

    @Test
    void indirectDependenciesAndSharedTargets() {
        var timeout = item(ConfigurationKind.TIMEOUT, "timeout", true);
        var src = item(ConfigurationKind.ADAPTER, "source", true, timeout);
        var tgt = item(ConfigurationKind.ADAPTER, "target", true, timeout);
        var active = item(ConfigurationKind.TRADE, "active", true, src, tgt);
        var stopped = item(ConfigurationKind.TRADE, "stopped", false, src);
        var base = new ConfigurationSnapshot(Map.of(timeout.id(), timeout, src.id(), src, tgt.id(), tgt,
                active.id(), active, stopped.id(), stopped), Map.of());
        assertEquals(List.of(active), CandidateGraph.impacted(base, List.of(timeout.id(), src.id())));
        assertEquals(List.of(timeout.version(), src.version(), tgt.version()).stream().sorted().toList(),
                CandidateGraph.dependencies(base, active));
        assertEquals(List.of(), CandidateGraph.impacted(base, List.of(UUID.randomUUID())));
    }
}
