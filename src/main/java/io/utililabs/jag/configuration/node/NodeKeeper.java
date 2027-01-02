package io.utililabs.jag.configuration.node;

import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeReadiness;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.configuration.RuntimeInstallation;
import io.utililabs.jag.configuration.node.NodeMembership.State;
import io.utililabs.jag.shared.TransactionIdGenerator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.TransactionException;

/**
 * 기동할 때 인스턴스를 등록하고 5초마다 거래 ID 예약과 하트비트를 갱신한다.
 * 설정 적용과 다른 스레드에서 돌아야 적용이 오래 걸려도 살아 있는 인스턴스가 죽은 것으로 보이지 않는다.
 */
public final class NodeKeeper implements SmartLifecycle {
    /** 다른 모든 구성 요소보다 먼저 시작하고 나중에 끝난다. */
    public static final int PHASE = -2000;
    private static final Logger LOG = LoggerFactory.getLogger(NodeKeeper.class);
    private static final int BEAT_SECONDS = 5;
    private static final long REFILL_MILLIS = 30_000;
    private static final long SKEW_WARNING = 1_000;
    private static final long SKEW_ALARM = 300_000;
    private static final String TRANSACTION_ID = "TRANSACTION_ID";
    private final RuntimeInstallation installation;
    private final NodeMembership membership;
    private final NodeSettings settings;
    private final LocalNode node;
    private final NodeReadiness readiness;
    private final CountDownLatch stopping = new CountDownLatch(1);
    private volatile Thread worker;
    private volatile boolean draining;
    private boolean reachable = true;
    private boolean skewed;

    /** 등록 전 준비된 잠금과 기록을 받는다. */
    public NodeKeeper(NodeMembership membership, NodeSettings settings, LocalNode node, NodeReadiness readiness,
                      RuntimeInstallation installation) {
        this.installation = installation;
        this.membership = membership;
        this.settings = settings;
        this.node = node;
        this.readiness = readiness;
    }

    /**
     * 등록을 마친 뒤 배경 작업을 시작한다. DB에 연결하지 못해도 이 호스트에서 등록한 적이 있으면 기동을 이어 가고 연결될 때까지 기다린다.
     * 처음 기동이면 잘못된 설정일 수 있으므로 멈춘다.
     */
    @Override
    public void start() {
        try {
            join();
        } catch (DataAccessException | TransactionException unreachable) {
            if (!membership.known()) {
                membership.close();
                throw new NodeRefused("TXID_HWM_UNAVAILABLE", "DB에 연결할 수 없어 처음 기동하는 인스턴스를 등록하지 못했습니다.");
            }
            readiness.block(NodeReadiness.MEMBERSHIP, "DB 연결을 기다리고 있습니다.");
            LOG.warn("DB에 연결할 수 없어 인스턴스 등록을 기다립니다.");
        } catch (RuntimeException refused) {
            membership.close();
            throw refused;
        }
        worker = Thread.ofVirtual().name("jag-node").start(() -> {
            try {
                run();
            } finally {
                // 늦게 끝난 등록·하트비트가 종료 보고를 덮지 않도록 작업 스레드가 직접 반납한다.
                release();
            }
        });
    }

    private void join() {
        var identity = membership.join(installation.requireInstalled());
        try {
            long now = System.currentTimeMillis();
            long start = membership.start(now);
            drain(settings.gateway() && membership.drained(identity));
            var generator = new TransactionIdGenerator(membership.transactionCode(), identity.generation(), settings.zone(), start,
                    System::currentTimeMillis, membership::reserve);
            generator.configureGid(membership.gid());
            node.join(identity,generator);
            if (start - now > SKEW_WARNING) {
                LOG.warn("TXID_CLOCK_SKEW 거래 ID를 현재 시각보다 {}ms 뒤의 시각부터 발급합니다.", start - now);
            }
        } catch (RuntimeException failed) {
            // 등록 직후 예약 파일 쓰기에 실패하면 실행하지 못한 기동의 임대를 즉시 반납한다.
            try {
                membership.leave(identity);
            } catch (RuntimeException unavailable) {
                failed.addSuppressed(unavailable);
            }
            throw failed;
        }
        readiness.clear(NodeReadiness.MEMBERSHIP);
        LOG.info("인스턴스를 등록했습니다. INST={} 기동 세대={}", identity.name(), identity.generation());
    }

    private void run() {
        try {
            while (!stopping.await(BEAT_SECONDS, TimeUnit.SECONDS)) {
                try {
                    refill();
                    beat();
                } catch (RuntimeException failed) {
                    // 디스크 기록 또는 재등록 오류 하나로 임대 갱신 스레드가 사라지지 않게 한다.
                    readiness.block(NodeReadiness.MEMBERSHIP, "인스턴스 등록과 거래 ID 예약을 확인하십시오.");
                    LOG.error("인스턴스 상태 갱신에 실패했습니다. 다음 주기에 다시 확인합니다.", failed);
                }
            }
        } catch (InterruptedException stopped) {
            Thread.currentThread().interrupt();
        }
    }

    /** DB와 무관하게 디스크 예약을 먼저 늘린다. 저장하지 못하면 중복 위험이 있으므로 새 거래를 받지 않는다. */
    private void refill() {
        if (!node.joined()) {
            return;
        }
        try {
            node.transactions().refill(REFILL_MILLIS);
            readiness.clear(TRANSACTION_ID);
        } catch (RuntimeException failed) {
            readiness.block(TRANSACTION_ID, "거래 ID 예약을 디스크에 저장할 수 없습니다.");
            LOG.error("거래 ID 예약을 저장하지 못했습니다.", failed);
        }
        long ahead = node.transactions().ahead();
        if (ahead > SKEW_WARNING != skewed) {
            skewed = ahead > SKEW_WARNING;
            if (skewed) {
                LOG.warn("서버 시계가 뒤로 가 거래 ID 시각이 {}ms 앞서 있습니다.", ahead);
            } else {
                LOG.info("거래 ID 시각이 서버 시계와 다시 맞습니다.");
            }
        }
        if (ahead > SKEW_ALARM) {
            LOG.error("TXID_CLOCK_SKEW 거래 ID 시각이 서버 시계보다 {}초 앞서 있습니다.", ahead / 1000);
        }
    }

    private void beat() {
        try {
            if (!node.joined()) {
                join();
                return;
            }
            boolean ready = readiness.ready() && !draining;
            var state = draining ? State.DRAINING : ready ? State.READY : State.NOT_READY;
            if (membership.beat(node.identity(), state, ready, String.join(" / ", readiness.reasons()))) {
                node.transactions().configureGid(membership.gid());
                readiness.clear(NodeReadiness.MEMBERSHIP);
            } else {
                readiness.block(NodeReadiness.MEMBERSHIP, "다른 기동이 같은 인스턴스 ID를 쓰고 있습니다.");
                LOG.error("NODE_ID_IN_USE 이 인스턴스의 등록이 다른 기동으로 바뀌어 새 거래를 받지 않습니다.");
            }
            readiness.authorityAvailable(true);
            if (!reachable) {
                reachable = true;
                LOG.info("DB 하트비트를 다시 보냅니다.");
            }
        } catch (NodeRefused refused) {
            readiness.block(NodeReadiness.MEMBERSHIP, refused.getMessage());
            LOG.error("{}", refused.getMessage());
        } catch (DataAccessException | TransactionException unreachable) {
            readiness.authorityAvailable(false);
            // DB가 멈춰도 마지막 설정으로 거래를 계속 처리한다. 같은 경고를 5초마다 남기지 않는다.
            if (reachable) {
                reachable = false;
                LOG.warn("DB 하트비트를 보내지 못했습니다. 마지막 설정으로 계속 처리합니다.");
            }
        }
    }

    /** 새 거래를 받지 않는 상태로 바꾼다. 처리 중인 거래는 계속한다. */
    public void drain(boolean enabled) {
        if (enabled) readiness.block(NodeReadiness.DRAINING, "신규 업무 요청을 받지 않습니다.");
        else readiness.clear(NodeReadiness.DRAINING);
        draining = enabled;
    }

    @Override
    public void stop() {
        readiness.block(NodeReadiness.MEMBERSHIP, "인스턴스가 종료 중입니다.");
        stopping.countDown();
        var running = worker;
        worker = null;
        if (running != null) {
            try {
                if (!running.join(Duration.ofSeconds(BEAT_SECONDS))) running.interrupt();
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private void release() {
        try {
            if (node.joined()) membership.leave(node.identity());
        } catch (DataAccessException | TransactionException unreachable) {
            LOG.warn("종료를 DB에 알리지 못했습니다. 하트비트가 만료되면 종료로 표시됩니다.");
        } finally {
            membership.close();
        }
    }

    @Override
    public boolean isRunning() {
        return worker != null;
    }

    @Override
    public int getPhase() {
        return PHASE;
    }
}
