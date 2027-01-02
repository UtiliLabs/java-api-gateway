package io.utililabs.jag.adapter.channel;

import org.jspecify.annotations.NonNull;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** 연결 풀 한 개의 수명이다. 설정 세대와 사용 거래가 각각 참조 하나를 점유한다. */
public final class ChannelRuntime<T extends AutoCloseable> {
    private static final Logger LOG = LoggerFactory.getLogger(ChannelRuntime.class);
    private final AtomicInteger references = new AtomicInteger(1);
    private final @NonNull T resource;

    /** 새로 준비한 세대가 첫 참조를 소유한다. */
    public ChannelRuntime(T resource) {
        this.resource = java.util.Objects.requireNonNull(resource);
    }

    /** 0으로 내려간 자원을 다시 열지 않는다. 교체와 경합해 실패하면 새 구성에서 다시 시작해야 한다. */
    public boolean retain() {
        for (;;) {
            int value = references.get();
            if (value == 0) return false;
            if (references.compareAndSet(value, Math.incrementExact(value))) return true;
        }
    }

    /** 점유에 성공한 호출자만 사용하며 종료 뒤 보관하지 않는다. */
    public T resource() {
        return resource;
    }

    /** 마지막 참조가 풀을 닫는다. 종료 오류가 이미 게시한 구성을 실패로 바꾸면 안 된다. */
    public void release() {
        int left = references.decrementAndGet();
        if (left < 0) throw new IllegalStateException("통신 설정 점유 중복 반환");
        if (left != 0) return;
        try {
            resource.close();
        } catch (Exception failure) {
            LOG.error("통신 설정 자원 종료 오류 {}", failure.getClass().getSimpleName());
        }
    }
}
