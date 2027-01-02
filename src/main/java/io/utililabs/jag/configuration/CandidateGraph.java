package io.utililabs.jag.configuration;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

/** 현재 구성의 직접·간접 참조를 한 번씩 순회한다. 여러 경로가 같은 거래에 닿더라도 한 번만 신청한다. */
final class CandidateGraph {
    private CandidateGraph() {}

    static List<ConfigurationItem<?>> impacted(ConfigurationSnapshot active, java.util.Collection<UUID> roots) {
        return reverseIndex(active).apply(roots);
    }

    /** 여러 설정의 개별 영향을 비교할 때 한 세대의 역방향 참조를 한 번만 구성한다. */
    static java.util.function.Function<java.util.Collection<UUID>,List<ConfigurationItem<?>>> reverseIndex(
            ConfigurationSnapshot active) {
        var parents = new HashMap<UUID, List<UUID>>();
        for (var item : active.items().values()) {
            for (var link : item.document().links()) {
                active.find(link.kind(), link.code()).ifPresent(target ->
                        parents.computeIfAbsent(target.id(), key -> new ArrayList<>()).add(item.id()));
            }
        }
        return roots -> impacted(active,roots,parents);
    }

    private static List<ConfigurationItem<?>> impacted(ConfigurationSnapshot active,java.util.Collection<UUID> roots,
                                                        java.util.Map<UUID,List<UUID>> parents) {
        var reached = new HashSet<UUID>();
        var pending = new ArrayDeque<UUID>();
        var impacted = new ArrayList<ConfigurationItem<?>>();
        reached.addAll(roots);
        pending.addAll(roots);
        while (!pending.isEmpty()) {
            for (var id : parents.getOrDefault(pending.remove(), List.of())) {
                if (!reached.add(id)) continue;
                pending.add(id);
                var item = active.items().get(id);
                if (item.type().kind() == ConfigurationKind.TRADE && item.document().enabled()) impacted.add(item);
            }
        }
        impacted.sort(Comparator.comparing(ConfigurationItem::id));
        return List.copyOf(impacted);
    }

    static List<UUID> dependencies(ConfigurationSnapshot candidate, ConfigurationItem<?> item) {
        var pending = new ArrayDeque<ConfigurationItem<?>>();
        var versions = new HashSet<UUID>();
        pending.add(item);
        while (!pending.isEmpty()) {
            for (var link : pending.remove().document().links()) {
                var target = candidate.find(link.kind(), link.code()).orElseThrow();
                if (versions.add(target.version())) pending.add(target);
            }
        }
        return versions.stream().sorted().toList();
    }
}
