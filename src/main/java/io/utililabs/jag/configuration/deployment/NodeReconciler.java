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
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 이 인스턴스의 설정을 DB의 운영 버전과 맞춘다. 변경 알림이 오면 바로, 오지 않아도 5초마다 DB와 대조한다.
 * 준비·전환은 이 스레드 하나에서만 하므로 거래 처리와 겹치지 않는다. DB가 멈추면 마지막 설정으로 계속 처리한다.
 */
public final class NodeReconciler implements SmartLifecycle {
    /** 인스턴스 등록 다음에 시작하고 수신 포트보다 먼저 끝나지 않는다. */
    public static final int PHASE = -1000;
    private static final Logger LOG = LoggerFactory.getLogger(NodeReconciler.class);
    private static final int TICK_MILLIS = io.utililabs.jag.configuration.DeploymentPolicy.POLL_MILLIS;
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
    private Confirmation pending;
    // 같은 세대의 이전 확인이 새 재적재 명령까지 완료하지 않게 작업 ID를 함께 보존한다.
    private UUID pendingReload;
    private long epoch;
    private long failedGeneration;
    private boolean connected = true;

    /** 계산기와 자원 확장점은 모듈 조립이 정한 순서로 받는다. */
    public NodeReconciler(DataSource source, JdbcClient db, TransactionTemplate transaction, String environment,
                          ReleaseReader reader, SnapshotCompiler compiler,
                          SnapshotRegistry registry, List<SnapshotResource> resources, ActivationCoordinator coordinator,
                          LocalNode node, NodeReadiness readiness, List<SecurityAuthorityObserver> observers) {
        this.source = source;
        this.environment = environment;
        this.assignments = new NodeAssignments(db, environment, transaction);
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
        worker = Thread.ofVirtual().name("jag-configuration").start(() -> {
            try {
                run();
            } finally {
                // 준비 자원은 대조 스레드만 해제한다. 종료 제한 시간을 넘긴 작업과 경합하지 않는다.
                drop();
            }
        });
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
                if (stopping.await(TICK_MILLIS, TimeUnit.MILLISECONDS)) return;
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            }
            // 알림 연결 실패가 일반 DB 조회까지 막지는 않는다. 보안 관측은 LISTEN 복구 후에만 재개한다.
            if (!connected) pollWithoutListener();
        }
    }

    private void pollWithoutListener() {
        try {
            reconcile();
        } catch (DataAccessException | TransactionException unavailable) {
            // 연결 단절은 이미 기록했다. 기존 거래 구성을 유지하고 다음 주기에 재시도한다.
        } catch (RuntimeException unexpected) {
            LOG.error("알림 중단 중 설정 대조를 완료하지 못했습니다.", unexpected);
        }
    }

    /** 수신 등록을 먼저 확정한 뒤 대조한다. 등록과 대조 사이의 변경을 놓치지 않는 순서다. */
    private void listen(Connection connection) throws SQLException {
        connection.setAutoCommit(true);
        try (var statement = connection.createStatement()) {
            statement.execute("LISTEN " + ActivationCoordinator.CHANNEL);
        }
        try {
            if (!connected) {
                connected = true;
                LOG.info("설정 변경 알림을 다시 받습니다.");
            }
            Class<? extends PGConnection> driver = PGConnection.class;
            var signals = connection.unwrap(driver);
            if (signals==null) throw new SQLException("설정 알림 연결을 얻지 못했습니다.");
            while (stopping.getCount() > 0) {
                reconcile();
                // 설정과 별개인 보안 확인에 실패해도 설정 대조 스레드와 마지막 정상 구성을 유지한다.
                if (node.joined()) {
                    for (var observer : observers) {
                        try {
                            observer.observe(node.identity());
                        } catch (RuntimeException failed) {
                            LOG.warn("보안 권위 대조에 실패했습니다. 다음 대조에서 다시 확인합니다.");
                        }
                    }
                }
                // 여러 알림이 쌓여도 대조는 한 번이면 된다. 내용은 보지 않고 DB의 현재 상태만 믿는다.
                signals.getNotifications(TICK_MILLIS);
            }
        } finally {
            for (var observer : observers) {
                try {
                    observer.disconnected();
                } catch (RuntimeException failure) {
                    // 관측기 하나가 실패해도 다른 관측기의 무효화와 풀 연결 정리를 끝낸다.
                    LOG.error("보안 권위 연결 종료 처리에 실패했습니다.",failure);
                }
            }
            // 대조 실패로 연결을 반환할 때도 풀에 이전 LISTEN이 남지 않아야 한다.
            try (var statement = connection.createStatement()) {
                statement.execute("UNLISTEN " + ActivationCoordinator.CHANNEL);
            } catch (SQLException failed) {
                // 수신 해제 여부가 불명확한 연결은 다음 사용자가 받지 않도록 폐기한다.
                connection.abort(value -> value.run());
                throw failed;
            }
        }
    }

    private void reconcile() {
        // 연속 변경이 쌓여도 종료 확인과 보안 권한 대조가 밀리지 않도록 한 번에 처리할 전환을 제한한다.
        for (int step = 0; step < 16 && stopping.getCount() > 0 && node.joined(); step++) {
            if (!step()) break;
        }
    }

    /** 한 단계를 처리한다. 이어서 할 일이 있을 수 있으면 참이다. */
    private boolean step() {
        var seen = assignments.read(node.identity());
        if (!seen.owner()) {
            readiness.block(NodeReadiness.MEMBERSHIP, "인스턴스 기동이 교체되어 설정 적용을 중지했습니다.");
            drop();
            return false;
        }
        // 연결 지연과 기동 교체를 구별한다. 마지막 정상 거래 구성은 유지하고 임대 회복 뒤 배정을 새로 읽는다.
        if (!seen.live()) {
            drop();
            return false;
        }
        var current = registry.current();
        if (seen.epoch() < epoch || seen.epoch() == epoch && (seen.generation() < current.generation()
                || seen.generation() == current.generation() && current.release() != null && !seen.release().equals(current.release()))) {
            // DB가 오래된 복제본으로 바뀌었다. 확정된 설정을 되돌리지 않고 운영자의 복구 확인을 기다린다.
            readiness.block(NodeReadiness.CONFIGURATION, "DB의 설정 버전이 이 인스턴스보다 오래되었습니다. 복구 상태를 확인하십시오.");
            return false;
        }
        if (!seen.release().equals(current.release()) || seen.generation() != current.generation()
                || seen.reload() && (pending==null || !seen.job().equals(pendingReload))) {
            return follow(seen);
        }
        epoch = seen.epoch();
        if (pendingReload != null && (!seen.reload() || !pendingReload.equals(seen.job()))) {
            // 이미 종료된 명령의 미확정 보고는 새 작업의 성공 시각으로 쓰지 않는다.
            pending = null;
            pendingReload = null;
        }
        // DB가 커밋 응답을 돌려주기 전에 끊어졌으면 세대와 기동을 먼저 재조회한다.
        // 메모리에 있는 설정을 다시 준비·활성화하지 않고 누락된 확인만 기록한다.
        if (!seen.confirmed() || !seen.expired() && seen.state() == NodeResult.RUNNING && seen.release().equals(seen.candidate())) {
            if (pending == null) { pendingReload=null; pending = confirmation(current, ConfigurationSnapshot.EMPTY); }
            if (!confirm()) return false;
        } else if (pending != null) {
            pending = null;
            coordinator.advance(environment);
        }
        readiness.clear(NodeReadiness.CONFIGURATION);
        if (seen.state() == NodeResult.PENDING && !seen.expired()) {
            prepare(seen);
            coordinator.advance(environment);
            return true;
        }
        if (prepared != null && (seen.expired() || seen.state() != NodeResult.RUNNING
                || !prepared.snapshot().release().equals(seen.candidate()))) {
            drop();
        }
        if (seen.expired() || seen.state() == NodeResult.SUCCESS || seen.state() == NodeResult.FAILED
                || seen.state() == NodeResult.RUNNING) {
            coordinator.advance(environment);
        }
        return false;
    }

    /** 운영 버전으로 전환한다. 미리 준비한 구성이면 바로 바꾸고, 꺼져 있었거나 늦게 합류했으면 지금 준비한다. */
    private boolean follow(Assignment seen) {
        try {
            if (seen.reload() || prepared == null || !prepared.snapshot().release().equals(seen.release())
                    || prepared.snapshot().generation() != seen.generation()) {
                drop();
                if (seen.domain()!=null && (!seen.confirmed() || currentGenerationChanged(seen)))
                    throw new IllegalStateException("기능별 재적재 전에 운영 세대를 확인해야 합니다.");
                prepared = build(seen.release(), seen.generation(),seen.reload(),seen.domain());
            }
        } catch (DataAccessException | TransactionException unreachable) {
            throw unreachable;
        } catch (Exception failure) {
            // 늦게 도착한 실패가 새 배정의 상태와 마지막 시도 시각을 덮지 않게 한다.
            if (!seen.stillAssigned(assignments.read(node.identity()))) return false;
            if (seen.reload() && seen.confirmed() && !currentGenerationChanged(seen)) {
                // 재적재 실패가 이미 검증된 동일 세대의 신규 유입을 중단시키지 않도록 한다.
                LOG.error("운영 설정 재적재 실패. 기존 세대를 유지합니다.",failure);
                assignments.reloadFailed(node.identity(),seen,failure instanceof ConfigurationRejected ? "INVALID":"RESOURCE");
                coordinator.advance(environment);
            } else behind(seen, failure);
            return false;
        }
        // 자원 준비는 DB 잠금 밖에서 오래 걸릴 수 있다. 그 사이 교체된 배정은 메모리에 게시하지 않는다.
        Assignment latest;
        try {
            latest=assignments.read(node.identity());
        } catch (RuntimeException unavailable) {
            drop();
            throw unavailable;
        }
        if (stopping.getCount()==0 || !seen.stillAssigned(latest)) {
            drop();
            return false;
        }
        var previous = registry.current();
        var next = prepared;
        prepared = null;
        next.resources().forEach(value -> value.activate());
        registry.replace(next.snapshot());
        // 게시 전까지 이전 구성을 읽은 거래도 그 세대의 풀을 얻을 수 있어야 한다.
        next.resources().forEach(value -> value.published());
        epoch = seen.epoch();
        failedGeneration = 0;
        pendingReload=seen.reload()?seen.job():null;
        pending = seen.domain()==null ? confirmation(next.snapshot(),seen.reload()?ConfigurationSnapshot.EMPTY:previous)
                : new Confirmation(seen.release(),seen.generation(),ReleaseReader.digest(next.snapshot().items().values()),List.of(seen.domain()));
        if (!confirm()) return false;
        readiness.clear(NodeReadiness.CONFIGURATION);
        LOG.info("설정 버전 {}을(를) 적용했습니다.", seen.generation());
        return true;
    }

    private static Confirmation confirmation(ConfigurationSnapshot next, ConfigurationSnapshot previous) {
        return new Confirmation(next.release(), next.generation(), ReleaseReader.digest(next.items().values()),
                List.copyOf(menus(previous, next)));
    }

    private boolean confirm() {
        if (!assignments.applied(node.identity(), pending.release(), pending.generation(), pending.digest(), pending.menus(),pendingReload)) {
            if (pendingReload==null) readiness.block(NodeReadiness.CONFIGURATION, "현재 기동과 운영 설정 세대를 다시 확인하고 있습니다.");
            return false;
        }
        coordinator.advance(environment);
        pending = null;
        pendingReload = null;
        return true;
    }

    private void prepare(Assignment seen) {
        try {
            drop();
            prepared = build(seen.candidate(), seen.generation() + 1,false,null);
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

    private boolean currentGenerationChanged(Assignment seen) {
        var current=registry.current();
        return current.generation()!=seen.generation() || !seen.release().equals(current.release());
    }

    private Candidate build(UUID release, long generation,boolean reload,String domain) throws Exception {
        var current = registry.current();
        // 명시적인 재적재는 버전 ID가 같아도 DB 원본과 요약값을 확인한다. 정상 전환은 기존 항목을 재사용한다.
        var source=reload && domain==null ? ConfigurationSnapshot.EMPTY : current;
        var known=source.items();
        if (domain!=null) {
            // 불변 버전 인덱스와 전체 요약은 검사하고 선택한 기능의 문서만 DB에서 다시 가져온다.
            known=new java.util.HashMap<>(known);
            known.values().removeIf(item->domain.equals(item.type().menu()));
        }
        var next = compiler.compile(source,reader.items(release,known)).released(release,generation);
        var ready = new ArrayList<SnapshotResource.Prepared>();
        try {
            for (var resource : resources) {
                ready.add(resource.prepare(current, next));
            }
        } catch (Exception failure) {
            discard(ready);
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
        // 모든 대상의 전환이 실패해도 작업 잠금이 영구히 남지 않도록 만료를 판정한다.
        if (seen.expired()) coordinator.advance(environment);
    }

    private void drop() {
        if (prepared != null) {
            var abandoned=prepared;
            prepared = null;
            discard(abandoned.resources());
        }
    }

    /** 준비 역순으로 해제한다. 한 자원의 종료 오류가 나머지 해제와 원래 실패 보고를 막지 않는다. */
    static void discard(List<SnapshotResource.Prepared> resources) {
        for (var resource:resources.reversed()) {
            try {
                resource.discard();
            } catch (RuntimeException failure) {
                LOG.error("전환하지 않은 설정의 준비 자원을 해제하지 못했습니다.",failure);
            }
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
                if (!running.join(java.time.Duration.ofMillis(TICK_MILLIS + 1000L))) {
                    running.interrupt();
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            }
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

    /** 가장 최근 메모리 전환의 확인에 필요한 값만 보관한다. 이전 스냅샷과 자원은 붙잡지 않는다. */
    private record Confirmation(UUID release, long generation, String digest, List<String> menus) {}

    private record Candidate(ConfigurationSnapshot snapshot, List<SnapshotResource.Prepared> resources) {}
}
