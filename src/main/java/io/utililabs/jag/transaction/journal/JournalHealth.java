package io.utililabs.jag.transaction.journal;

import io.utililabs.jag.configuration.NodeReadiness;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.transaction.DispatchLedger.Reservation;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * 파일시스템 조회는 전용 감시 스레드만 수행한다. 저널·페이지·보류 파일의 실제 디스크 사용량과
 * 표본 사이 접수분, 진행 중 거래의 마감 여유를 보수적으로 반영한다.
 */
public final class JournalHealth implements AutoCloseable {
    private static final String CAUSE = "JOURNAL_CAPACITY";
    private final JournalCapacity capacity;
    private final ScheduledThreadPoolExecutor monitor = new ScheduledThreadPoolExecutor(1,
            Thread.ofPlatform().name("jag-journal-health").factory());
    private final NodeReadiness readiness;
    private final Path directory;

    /** 시작 시 디스크 확인 전에는 거래를 받지 않는다. */
    public JournalHealth(NodeSettings node, NodeReadiness readiness) {
        this.readiness = readiness;
        directory = node.directory();
        capacity = new JournalCapacity(node.connectors().stream().mapToInt(NodeSettings.Connector::maxConnections)
                .reduce(0, Math::addExact));
        readiness.block(CAUSE, "거래 기록 여유 공간을 확인하고 있습니다.");
        monitor.scheduleWithFixedDelay(this::sample, 0, 1, TimeUnit.SECONDS);
    }

    private void sample() {
        long before = capacity.sampleStart();
        try {
            var store = Files.getFileStore(directory);
            long floor = store.getTotalSpace() / 100 * (100 - JournalServerConfig.DANGER_PERCENT);
            long bytes = store.getUsableSpace() - floor;
            if (capacity.refresh(before, bytes)) readiness.clear(CAUSE);
            else readiness.block(CAUSE, "거래 기록 저장소의 위험 임계에 도달했습니다.");
        } catch (IOException | RuntimeException unavailable) {
            capacity.block();
            readiness.block(CAUSE, "거래 기록 저장소를 확인할 수 없습니다.");
        }
    }

    /** 거절 가능성이 있는 동안 건별 기록 한 자리를 먼저 예약한다. 정상 마감 후에만 반납한다. */
    public Reservation reserve() {
        return capacity.reserve();
    }

    @Override
    public void close() {
        monitor.shutdownNow();
        capacity.block();
    }
}
