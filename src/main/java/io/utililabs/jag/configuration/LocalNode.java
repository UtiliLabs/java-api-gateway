package io.utililabs.jag.configuration;

import java.util.Objects;
import java.util.concurrent.atomic.AtomicReference;
import io.utililabs.jag.shared.TransactionIdGenerator;

/**
 * 실행 중인 이 인스턴스의 식별 값과 거래 ID 채번기를 제공한다. DB가 늦게 준비되면 등록 전 상태로 기다린다.
 * 거래를 받는 모듈은 {@link NodeReadiness#ready()}가 참일 때만 쓰므로 등록 전에 부르는 것은 호출 순서 오류다.
 */
public final class LocalNode {
    private final AtomicReference<Joined> joined = new AtomicReference<>();

    /** 등록을 마쳤는지 알려 준다. */
    public boolean joined() {
        return joined.get() != null;
    }

    /** 등록된 식별 값이다. */
    public NodeIdentity identity() {
        return required().identity();
    }

    /** 이 기동이 쓰는 거래 ID 채번기다. */
    public TransactionIdGenerator transactions() {
        return required().transactions();
    }

    /** 등록을 마친 뒤 한 번만 부른다. */
    public void join(NodeIdentity identity, TransactionIdGenerator transactions) {
        if (!joined.compareAndSet(null, new Joined(identity, transactions))) {
            throw new IllegalStateException("이미 등록된 인스턴스입니다.");
        }
    }

    private Joined required() {
        var value = joined.get();
        if (value == null) {
            throw new IllegalStateException("인스턴스 등록이 끝나지 않았습니다.");
        }
        return value;
    }

    private record Joined(NodeIdentity identity, TransactionIdGenerator transactions) {
        private Joined {
            Objects.requireNonNull(identity);
            Objects.requireNonNull(transactions);
        }
    }
}
