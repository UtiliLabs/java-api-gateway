package io.utililabs.jag.configuration.deployment;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import io.utililabs.jag.configuration.ConfigurationRejected;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeReadiness;
import io.utililabs.jag.configuration.SecurityAuthorityObserver;
import io.utililabs.jag.configuration.SnapshotResource;
import io.utililabs.jag.configuration.deployment.NodeAssignments.Assignment;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.snapshot.SnapshotCompiler;
import io.utililabs.jag.configuration.snapshot.SnapshotRegistry;
import org.postgresql.PGConnection;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.TransactionException;

/**
 * 이 인스턴스의 설정을 DB의 운영 버전과 맞춘다. 변경 알림이 오면 바로, 오지 않아도 5초마다 DB와 대조한다.
 * 준비·전환은 이 스레드 하나에서만 하므로 거래 처리와 겹치지 않는다. DB가 멈추면 마지막 설정으로 계속 처리한다.
 */
public final class NodeReconciler implements SmartLifecycle {
    /** 인스턴스 등록 다음에 시작하고 수신 포트보다 먼저 끝나지 않는다. */
    public static final int PHASE = -1000;
    private static final Logger LOG = LoggerFactory.getLogger(NodeReconciler.class);
    private static final int TICK_MILLIS = 5_000;
    private static final int RECONNECT_SECONDS = 3;
    private final DataSource source;
    private final NodeAssignments assignments;
    private final ReleaseReader reader;
    private final SnapshotCompiler compiler;
    private final SnapshotRegistry registry;
    private final List<SnapshotResource> resources;
    private final List<SecurityAuthorityObserver> observers;
    private final ActivationCoordinator coordinator;
    private final LocalNode node;
    private final NodeReadiness readiness;
    private final String environment;
    private final CountDownLatch stopping = new CountDownLatch(1);
    private volatile Thread worker;
    private Candidate prepared;
    private long epoch;
    private long failedGeneration;
    private boolean connected = true;

    /** 계산기와 자원 확장점은 모듈 조립이 정한 순서로 받는다. */
    public NodeReconciler(DataSource source, JdbcClient db, String environment, ReleaseReader reader, SnapshotCompiler compiler,
                          SnapshotRegistry registry, List<SnapshotResource> resources, ActivationCoordinator coordinator,
                          LocalNode node, NodeReadiness readiness, List<SecurityAuthorityObserver> observers) {
        this.source = source;
        this.environment = environment;
        this.assignments = new NodeAssignments(db, environment);
        this.reader = reader;
        this.compiler = compiler;
        this.registry = registry;
        this.resources = List.copyOf(resources);
        this.observers = List.copyOf(observers);
        this.coordinator = coordinator;
        this.node = node;
        this.readiness = readiness;
    }

    /** 수신을 시작하기 전에 운영 버전을 먼저 적재한다. 적재하지 못하면 준비되지 않은 상태로 두고 배경에서 다시 시도한다. */
    @Override
    public void start() {
        try {
            reconcile();
        } catch (DataAccessException | TransactionException unreachable) {
            LOG.warn("DB에 연결할 수 없어 설정 적재를 기다립니다.");
        }
        worker = Thread.ofVirtual().name("jag-configuration").start(this::run);
    }

    private void run() {
        while (stopping.getCount() > 0) {
            try (var connection = source.getConnection()) {
                listen(connection);
            } catch (SQLException | DataAccessException | TransactionException lost) {
                if (connected) {
                    connected = false;
                    LOG.warn("설정 변경 알림을 받는 DB 연결이 끊겼습니다. 마지막 설정으로 계속 처리하며 다시 연결합니다.");
                }
            } catch (RuntimeException unexpected) {
                // 동기화 스레드가 끝나면 이후 변경을 영영 받지 못한다. 원인을 남기고 다시 시작한다.
                LOG.error("설정 대조 중 오류가 발생해 다시 시도합니다.", unexpected);
            }
            try {
                stopping.await(RECONNECT_SECONDS, TimeUnit.SECONDS);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            }
        }
    }

    /** 수신 등록을 먼저 확정한 뒤 대조한다. 등록과 대조 사이의 변경을 놓치지 않는 순서다. */
    private void listen(Connection connection) throws SQLException {
        connection.setAutoCommit(true);
        try (var statement = connection.createStatement()) {
            statement.execute("LISTEN " + ActivationCoordinator.CHANNEL);
        }
        if (!connected) {
            connected = true;
            LOG.info("설정 변경 알림을 다시 받습니다.");
        }
        var signals = connection.unwrap(PGConnection.class);
        while (stopping.getCount() > 0) {
            reconcile();
            // 설정과 별개인 보안 확인에 실패해도 설정 대조 스레드와 마지막 정상 구성을 유지한다.
            if (node.joined()) {
                for (var observer : observers) {
                    try {
                        observer.observe(node.identity());
                    } catch (RuntimeException failed) {
                        LOG.warn("관리 권한 확인 기록을 남기지 못했습니다. 다음 대조에서 다시 확인합니다.");
                    }
                }
            }
            // 여러 알림이 쌓여도 대조는 한 번이면 된다. 내용은 보지 않고 DB의 현재 상태만 믿는다.
            signals.getNotifications(TICK_MILLIS);
        }
        // 풀에 돌려준 연결에 수신 등록이 남지 않게 한다.
        try (var statement = connection.createStatement()) {
            statement.execute("UNLISTEN *");
        }
    }

    private void reconcile() {
        while (stopping.getCount() > 0 && node.joined() && step()) {
            // 준비와 전환이 이어지면 다음 신호를 기다리지 않고 바로 진행한다.
        }
    }

    /** 한 단계를 처리한다. 이어서 할 일이 있을 수 있으면 참이다. */
    private boolean step() {
        var seen = assignments.read(node.identity());
        var current = registry.current();
        if (seen.generation() < current.generation() && seen.epoch() <= epoch) {
            // DB가 오래된 복제본으로 바뀌었다. 확정된 설정을 되돌리지 않고 운영자의 복구 확인을 기다린다.
            readiness.block(NodeReadiness.CONFIGURATION, "DB의 설정 버전이 이 인스턴스보다 오래되었습니다. 복구 상태를 확인하십시오.");
            return false;
        }
        if (!seen.release().equals(current.release())) {
            return follow(seen);
        }
        epoch = seen.epoch();
        readiness.clear(NodeReadiness.CONFIGURATION);
        if (seen.state() == NodeResult.PENDING && !seen.expired()) {
            prepare(seen);
            coordinator.advance(environment);
            return true;
        }
        if (prepared != null && !prepared.snapshot().release().equals(seen.candidate())) {
            drop();
        }
        if (seen.expired()) {
            coordinator.advance(environment);
        }
        return false;
    }

    /** 운영 버전으로 전환한다. 미리 준비한 구성이면 바로 바꾸고, 꺼져 있었거나 늦게 합류했으면 지금 준비한다. */
    private boolean follow(Assignment seen) {
        try {
            if (prepared == null || !prepared.snapshot().release().equals(seen.release())) {
                drop();
                prepared = build(seen.release(), seen.generation());
            }
        } catch (DataAccessException | TransactionException unreachable) {
            throw unreachable;
        } catch (Exception failure) {
            behind(seen, failure);
            return false;
        }
        var previous = registry.current();
        var next = prepared;
        prepared = null;
        next.resources().forEach(SnapshotResource.Prepared::activate);
        registry.replace(next.snapshot());
        epoch = seen.epoch();
        failedGeneration = 0;
        readiness.clear(NodeReadiness.CONFIGURATION);
        assignments.applied(node.identity(), seen.release(), seen.generation(),
                ReleaseReader.digest(next.snapshot().items().values()), menus(previous, next.snapshot()));
        coordinator.advance(environment);
        LOG.info("설정 버전 {}을(를) 적용했습니다.", seen.generation());
        return true;
    }

    private void prepare(Assignment seen) {
        try {
            drop();
            prepared = build(seen.candidate(), seen.generation() + 1);
            assignments.prepared(node.identity(), seen.job());
        } catch (DataAccessException | TransactionException unreachable) {
            throw unreachable;
        } catch (ConfigurationRejected rejected) {
            LOG.warn("설정을 준비하지 못했습니다: {}", rejected.getMessage());
            assignments.failed(node.identity(), seen.job(), "INVALID", rejected.getMessage());
        } catch (Exception failure) {
            LOG.warn("설정에 필요한 자원을 준비하지 못했습니다.", failure);
            assignments.failed(node.identity(), seen.job(), "RESOURCE", "연결 자원을 준비하지 못했습니다. 인스턴스 로그를 확인하십시오.");
        }
    }

    private Candidate build(UUID release, long generation) throws Exception {
        var current = registry.current();
        var next = compiler.compile(current, reader.items(release, current.items())).released(release, generation);
        var ready = new ArrayList<SnapshotResource.Prepared>();
        try {
            for (var resource : resources) {
                ready.add(resource.prepare(current, next));
            }
        } catch (Exception failure) {
            ready.forEach(SnapshotResource.Prepared::discard);
            throw failure;
        }
        return new Candidate(next, ready);
    }

    /** 운영 버전을 따라가지 못했다. 지금 설정으로 계속 처리하되 다른 인스턴스와 다른 결과를 내지 않도록 새 요청은 받지 않는다. */
    private void behind(Assignment seen, Exception failure) {
        readiness.block(NodeReadiness.CONFIGURATION, "설정 버전 " + seen.generation() + "을(를) 적용하지 못했습니다.");
        if (failedGeneration != seen.generation()) {
            failedGeneration = seen.generation();
            LOG.error("설정 버전 {}을(를) 적용하지 못했습니다.", seen.generation(), failure);
        }
        assignments.behind(node.identity(), seen.generation(), failure instanceof ConfigurationRejected ? "INVALID" : "RESOURCE");
    }

    private void drop() {
        if (prepared != null) {
            prepared.resources().forEach(SnapshotResource.Prepared::discard);
            prepared = null;
        }
    }

    /** 이번에 바뀐 메뉴다. 처음 적재하면 모든 메뉴가 들어간다. */
    private static TreeSet<String> menus(ConfigurationSnapshot previous, ConfigurationSnapshot next) {
        var menus = new TreeSet<String>();
        next.items().forEach((id, item) -> {
            var old = previous.items().get(id);
            if (old == null || !old.version().equals(item.version())) {
                menus.add(item.type().menu());
            }
        });
        previous.items().forEach((id, item) -> {
            if (!next.items().containsKey(id)) {
                menus.add(item.type().menu());
            }
        });
        return menus;
    }

    @Override
    public void stop() {
        stopping.countDown();
        var running = worker;
        worker = null;
        if (running != null) {
            // 알림을 기다리는 소켓 읽기를 끝낸다. 전환 중이면 끝날 때까지 잠시 기다린다.
            try {
                running.join(TimeUnit.MILLISECONDS.toMillis(TICK_MILLIS));
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            }
        }
        drop();
    }

    @Override
    public boolean isRunning() {
        return worker != null;
    }

    @Override
    public int getPhase() {
        return PHASE;
    }

    private record Candidate(ConfigurationSnapshot snapshot, List<SnapshotResource.Prepared> resources) {}
}
