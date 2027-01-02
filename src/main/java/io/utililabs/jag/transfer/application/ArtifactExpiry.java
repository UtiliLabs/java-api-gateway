package io.utililabs.jag.transfer.application;

import io.utililabs.jag.configuration.NodeSettings;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 만료된 보호 조각을 한 번에 32개까지만 회수한다. 노드 간 중복 처리는 DB 행 잠금으로 막는다. */
public final class ArtifactExpiry implements SmartLifecycle {
    private static final Logger LOG = LoggerFactory.getLogger(ArtifactExpiry.class);
    private final String environment;
    private final TransferJobStore jobs;
    private volatile ScheduledExecutorService timer;

    /** 이관 작업을 담당하는 관리 노드에만 설치한다. */
    public ArtifactExpiry(NodeSettings settings,JdbcClient db) {
        this.environment = settings.environment();
        this.jobs = new TransferJobStore(db);
    }

    @Override
    public synchronized void start() {
        if (isRunning()) return;
        timer = Executors.newSingleThreadScheduledExecutor(Thread.ofPlatform().name("jag-transfer-expiry").daemon().factory());
        timer.scheduleWithFixedDelay(this::clean,60,60,TimeUnit.SECONDS);
    }

    private void clean() {
        try {
            jobs.expire(environment);
        } catch (RuntimeException problem) {
            LOG.warn("이관 만료 자료 정리 실패. 다음 주기에 다시 시도합니다. 유형 {}",problem.getClass().getSimpleName());
        }
    }

    @Override
    public synchronized void stop() {
        if (timer!=null) timer.shutdownNow();
    }

    @Override
    public boolean isRunning() {
        var current = timer;
        return current!=null && !current.isShutdown();
    }
}
