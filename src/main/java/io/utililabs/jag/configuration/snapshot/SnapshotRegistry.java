package io.utililabs.jag.configuration.snapshot;

import java.util.Objects;
import java.util.concurrent.atomic.AtomicReference;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.ConfigurationSnapshot;

/** 이 인스턴스가 지금 쓰는 스냅샷 하나를 가리킨다. 바꿀 때는 참조를 한 번에 교체하므로 거래가 섞인 설정을 보지 않는다. */
public final class SnapshotRegistry implements ActiveConfiguration {
    private final AtomicReference<ConfigurationSnapshot> current = new AtomicReference<>(ConfigurationSnapshot.EMPTY);

    @Override
    public ConfigurationSnapshot current() {
        return current.get();
    }

    /** 준비가 끝난 스냅샷으로 바꾼다. 설정 동기화 스레드만 부른다. 이전 스냅샷은 그것을 잡은 거래가 끝나면 회수된다. */
    public void replace(ConfigurationSnapshot next) {
        if (Objects.requireNonNull(next).release() == null) {
            throw new IllegalArgumentException("적용 버전이 정해지지 않은 구성입니다.");
        }
        current.set(next);
    }
}
