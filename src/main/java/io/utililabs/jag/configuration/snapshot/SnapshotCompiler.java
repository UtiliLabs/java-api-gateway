package io.utililabs.jag.configuration.snapshot;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.SnapshotContributor;

/**
 * 구성 항목과 모듈의 계산 결과를 묶어 스냅샷을 만든다. 저장 전 검증과 인스턴스의 적용 준비가 같은 코드를 쓴다.
 * 계산만 하므로 여러 스레드가 동시에 불러도 된다.
 */
public final class SnapshotCompiler {
    private final Map<Class<?>, SnapshotContributor<?>> contributors;

    /** 같은 결과 타입을 만드는 확장점이 둘이면 기동을 멈춘다. */
    public SnapshotCompiler(Collection<SnapshotContributor<?>> contributors) {
        var registered = new HashMap<Class<?>, SnapshotContributor<?>>();
        for (var contributor : contributors) {
            if (registered.put(contributor.part(), contributor) != null) {
                throw new IllegalStateException("같은 설정 계산 결과가 두 번 등록되었습니다: " + contributor.part().getName());
            }
        }
        this.contributors = Map.copyOf(registered);
    }

    /**
     * 후보 전체를 검증하고 계산한다. 동작할 수 없는 설정이 하나라도 있으면 모든 사유를 모아
     * {@link io.utililabs.jag.configuration.ConfigurationRejected}로 거절한다.
     *
     * @param previous 지금 쓰는 구성. 바뀌지 않은 계산 결과를 다시 쓴다
     */
    public ConfigurationSnapshot compile(ConfigurationSnapshot previous, Map<UUID, ConfigurationItem<?>> items) {
        var draft = new CompilationDraft(previous, new ConfigurationSnapshot(items, Map.of()), contributors);
        draft.checkLinks();
        // 참조가 끊긴 채로 계산하면 같은 원인의 오류가 여러 번 나온다.
        draft.failIfRejected();
        contributors.keySet().forEach(draft::part);
        draft.failIfRejected();
        return new ConfigurationSnapshot(items, draft.parts());
    }
}
