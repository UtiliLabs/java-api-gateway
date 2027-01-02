package io.utililabs.jag.configuration.snapshot;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationProblem;
import io.utililabs.jag.configuration.ConfigurationRejected;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.SnapshotContributor;
import io.utililabs.jag.configuration.SnapshotDraft;

/** 한 번의 계산에만 쓰는 작업 공간이다. 한 스레드에서만 쓴다. */
final class CompilationDraft implements SnapshotDraft {
    private final ConfigurationSnapshot previous;
    private final ConfigurationSnapshot next;
    private final Map<Class<?>, SnapshotContributor<?>> contributors;
    private final Map<Class<?>, Object> parts = new HashMap<>();
    private final Set<Class<?>> running = new LinkedHashSet<>();
    private final List<ConfigurationProblem> problems = new ArrayList<>();
    private Set<UUID> affected;
    private Map<ConfigurationKind, List<Usage>> usages;

    CompilationDraft(ConfigurationSnapshot previous, ConfigurationSnapshot next,
                     Map<Class<?>, SnapshotContributor<?>> contributors) {
        this.previous = previous;
        this.next = next;
        this.contributors = contributors;
    }

    @Override
    public <T extends ConfigurationDocument> Collection<ConfigurationItem<T>> all(ConfigurationType<T> type) {
        return next.all(type);
    }

    @Override
    public <T extends ConfigurationDocument> Optional<ConfigurationItem<T>> find(ConfigurationType<T> type, String code) {
        return next.find(type, code);
    }

    @Override public Optional<ConfigurationItem<?>> find(ConfigurationKind kind,String code) {
        return next.find(kind,code);
    }

    @Override public Collection<ConfigurationItem<?>> all(ConfigurationKind kind) {
        return next.all(kind);
    }

    @Override
    public <V> @NonNull V part(Class<V> type) {
        Object value = parts.get(type);
        if (value == null) {
            var contributor = contributors.get(type);
            if (contributor == null || !running.add(type)) {
                throw new IllegalStateException("설정 계산 순서를 정할 수 없습니다: " + running + " → " + type.getSimpleName());
            }
            value = contributor.contribute(this);
            parts.put(type, value);
            running.remove(type);
        }
        return requireNonNull(type.cast(value));
    }

    @Override
    public <V> Optional<V> previous(Class<V> type) {
        return previous.previous(type);
    }

    @Override
    public boolean affected(ConfigurationItem<?> item) {
        if (affected == null) {
            affected = spread();
        }
        return affected.contains(item.id());
    }

    @Override
    public List<Usage> usages(ConfigurationKind kind) {
        if (usages == null) {
            usages = next.items().values().stream()
                    .flatMap(item -> item.document().links().stream().<Usage>map(link -> new Usage(item, link)))
                    .collect(Collectors.groupingBy(usage -> usage.link().kind()));
        }
        return usages.getOrDefault(kind, List.of());
    }

    @Override
    public void reject(ConfigurationItem<?> item, String message) {
        problems.add(new ConfigurationProblem(item.type().kind(), item.code(), message));
    }

    /** 가리키는 대상이 구성에 모두 있는지 확인한다. 대상의 사용 여부 같은 업무 조건은 소유 모듈이 판단한다. */
    void checkLinks() {
        next.items().values().forEach(item -> item.document().links().forEach(link -> {
            if (next.find(link.kind(), link.code()).isEmpty()) {
                reject(item, "참조하는 설정이 없습니다: " + link.code());
            }
        }));
    }

    void failIfRejected() {
        if (!problems.isEmpty()) {
            throw new ConfigurationRejected(problems);
        }
    }

    Map<Class<?>, Object> parts() {
        return parts;
    }

    /** 바뀐 항목에서 시작해 그것을 직접·간접으로 가리키는 항목까지 모은다. */
    private Set<UUID> spread() {
        var reached = new HashSet<UUID>();
        next.items().forEach((id, item) -> {
            var old = previous.items().get(id);
            // 일반 대조는 같은 버전의 불변 항목 인스턴스를 재사용한다. 명시적으로 다시 읽은 항목과 참조자는 재계산한다.
            if (old != item) {
                reached.add(id);
            }
        });
        if (reached.isEmpty()) {
            return reached;
        }
        var users = new HashMap<UUID, List<UUID>>();
        next.items().values().forEach(item -> item.document().links().forEach(link -> next.find(link.kind(), link.code())
                .ifPresent(target -> users.computeIfAbsent(target.id(), _ -> new ArrayList<>()).add(item.id()))));
        var queue = new ArrayDeque<>(reached);
        while (!queue.isEmpty()) {
            for (UUID user : users.getOrDefault(queue.poll(), List.of())) {
                if (reached.add(user)) {
                    queue.add(user);
                }
            }
        }
        return reached;
    }
}
