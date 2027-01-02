package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.DeploymentTarget;
import io.utililabs.jag.configuration.DeploymentPolicy;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.deployment.DeploymentLedger.Job;
import io.utililabs.jag.configuration.deployment.DeploymentLedger.JobState;
import io.utililabs.jag.configuration.deployment.DeploymentLedger.Result;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.ReleaseStore.Active;
import io.utililabs.jag.configuration.revision.ReleaseStore.ReleaseState;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 운영 버전을 바꾸는 유일한 곳이다. 환경마다 잠금 하나로 줄을 세워 한 번에 한 작업만 진행한다.
 * 모든 대상이 준비를 마치면 운영 버전을 바꾸고, 모든 대상이 전환을 확인하면 끝낸다. 한 대라도 준비하지 못하면 바꾸지 않는다.
 *
 * <p>진행은 어느 인스턴스가 불러도 된다. 지휘하는 인스턴스가 따로 없으므로 한 대가 멈춰도 나머지가 이어 간다.
 */
public final class ActivationCoordinator {
    /** 변경을 알리는 통로다. 알림은 빨리 깨우는 신호일 뿐이며 놓쳐도 주기 대조가 따라잡는다. */
    static final String CHANNEL = "jag_configuration";
    private final JdbcClient db;
    private final TransactionTemplate transaction;
    private final ReleaseStore releases;
    private final DeploymentLedger ledger;

    /** 업무 저장과 같은 데이터 원천과 트랜잭션을 쓴다. */
    public ActivationCoordinator(JdbcClient db, TransactionTemplate transaction, ReleaseStore releases) {
        this.db = db;
        this.transaction = transaction;
        this.releases = releases;
        this.ledger = new DeploymentLedger(db);
    }

    /**
     * 저장과 같은 트랜잭션에서 적용을 요청한다. 호출자는 {@link ReleaseStore#lock}으로 환경을 잠근 상태여야 한다.
     * 앞선 적용이 없으면 바로 시작하고, 있으면 그 뒤에 최신 운영 버전 위에서 이어진다.
     */
    public UUID request(String environment, UUID owner, DeploymentPlan plan, UUID parent) {
        // 승인 시 대조한 기준을 대기열에 보존한다. 앞선 작업이 운영 구성을 바꾸면 묵시적으로 재승인하지 않는다.
        if (plan.cause()==DeploymentPlan.Cause.RETRY || plan.cause()==DeploymentPlan.Cause.NODE_RESYNC) throw new IllegalArgumentException("재적용은 현재 세대만 사용합니다.");
        ledger.requireAvailable(environment, plan);
        if (plan.cause() == DeploymentPlan.Cause.APPLY || plan.cause()==DeploymentPlan.Cause.SAVE) {
            var base = releases.active(environment);
            plan = new DeploymentPlan(plan.cause(), plan.reason(), plan.changes(), base.release(), base.generation(), null,plan.mode(),plan.policy(),plan.minimum());
        }
        UUID job = ledger.enqueue(environment, owner, plan, parent);
        step(environment);
        return job;
    }

    /** 승인 근거를 고정해 예약한다. 대기열에는 실행 시점에 재검증한 후 넣는다. */
    public UUID reserve(String environment,UUID owner,DeploymentPlan plan,java.time.OffsetDateTime at,
                        String zone,String evidence) {
        if (plan.cause()!=DeploymentPlan.Cause.APPLY || plan.base()==null) throw new IllegalArgumentException("승인본만 예약할 수 있습니다.");
        ledger.requireAvailable(environment,plan);
        var job=ledger.enqueue(environment,owner,plan,null);
        ledger.reserve(job,environment,at,zone,evidence,plan);
        return job;
    }

    /** 권한·승인·세대·기동을 재확인한 예약을 원래 작업 번호로 시작한다. */
    public void startReserved(UUID job,String environment,UUID owner,DeploymentPlan plan) {
        ledger.requireAvailable(environment,plan);
        ledger.claim(job,environment,owner,plan);
        step(environment);
    }

    /** 호출자가 환경을 잠근 뒤 원 작업과 재적용 대상의 기동을 대조한 경우에만 사용한다. */
    UUID retry(String environment, UUID owner, UUID parent, DeploymentPlan plan, byte[] digest,
               List<DeploymentLedger.Target> targets) {
        var active = releases.active(environment);
        boolean reload=plan.cause()==DeploymentPlan.Cause.NODE_RESYNC && parent==null && targets.size()==1;
        if ((!reload && plan.cause()!=DeploymentPlan.Cause.RETRY) || !active.release().equals(plan.release())
                || plan.from()+1!=active.generation() || targets.isEmpty() || ledger.running(environment).isPresent()
                || ledger.waiting(environment).isPresent()) throw io.utililabs.jag.shared.SafeFailure.conflict();
        var id = ledger.enqueue(environment,owner,plan,parent);
        // 이미 활성인 구성이다. 준비나 전환 없이 지정한 기동에서만 현재 세대의 확인을 새로 받는다.
        var limits=DeploymentPolicy.read(db,environment);
        ledger.begin(id,plan.timed(limits),digest,targets,plan.mode()==DeploymentPolicy.Mode.ROLLING
                ? limits.prepareSeconds()+limits.confirmSeconds() : limits.confirmSeconds());
        wake(environment);
        return id;
    }


    /** 미리보기와 확정에서 같은 대상을 계산한다. 확정 호출은 환경 잠금 다음에 노드 잠금을 얻는다. */
    public List<DeploymentTarget> destinations(String environment,boolean lock,boolean needsGateway) {
        if (ledger.running(environment).isPresent() || ledger.waiting(environment).isPresent())
            throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.BUSY","진행 중인 적용이 끝나면 다시 확인하세요.");
        return ledger.targets(environment,lock,needsGateway).stream().<DeploymentTarget>map(t->new DeploymentTarget(t.name(),t.boot())).toList();
    }

    /** 실제 작업에 배정된 기동 목록과 사전 확인 목록이 다르면 접수 트랜잭션을 취소한다. */
    public void requireDestinations(UUID job,List<DeploymentTarget> expected) {
        if (expected.isEmpty() || !expected.equals(ledger.requested(job)))
            throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.NODE_CHANGED","대상 인스턴스가 달라졌습니다. 적용 계획을 다시 확인하세요.");
    }

    /** 편집과 동기화가 분리된 그룹은 저장 근거만 봉인한다. 배포 작업이나 운영 세대는 만들지 않는다. */
    public UUID defer(String environment,UUID owner,DeploymentPlan plan,List<ConfigurationItem<?>> impacted) {
        if (plan.cause()!=DeploymentPlan.Cause.SAVE || plan.changes().stream().anyMatch(c->c.version()==null && c.retiredVersion()==null))
            throw io.utililabs.jag.shared.SafeFailure.forbidden();
        ledger.requireAvailable(environment,plan);
        return new SystemApprovalStore(db).record(environment,owner,null,plan,impacted);
    }

    /** 관리 메뉴의 저장과 영향 거래 재검증 결과를 같은 적용 작업에 연결한다. 실패하면 작업 접수도 취소된다. */
    public UUID managed(String environment, UUID owner, DeploymentPlan plan, List<ConfigurationItem<?>> impacted) {
        if (plan.cause() != DeploymentPlan.Cause.SAVE) throw new IllegalArgumentException("관리 메뉴 저장만 가능합니다.");
        var id = request(environment, owner, plan, null);
        new SystemApprovalStore(db).record(environment, owner, id, plan, impacted);
        return id;
    }

    /** 대상의 보고나 시간 초과를 반영해 나아갈 수 있는 만큼 나아간다. 여러 인스턴스가 동시에 불러도 한 번만 처리한다. */
    public void advance(String environment) {
        transaction.executeWithoutResult(_ -> {
            releases.lock(environment);
            step(environment);
        });
    }

    private void step(String environment) {
        boolean moved = true;
        while (moved) {
            var job = ledger.running(environment).orElse(null);
            if (job != null) {
                moved = progress(environment, job);
            } else {
                var next = ledger.waiting(environment).orElse(null);
                moved = next != null && !start(environment, next);
            }
        }
    }

    /** 인스턴스가 할 일이 생겼을 때만 깨운다. 커밋해야 전달되므로 저장이 취소되면 알림도 나가지 않는다. */
    private void wake(String environment) {
        db.sql("SELECT pg_notify(:channel, :env)").param("channel", CHANNEL).param("env", environment)
                .query((_, _) -> true).single();
    }

    /** 대기 작업을 시작한다. 대상이 없으면 저장된 변경을 적용 대기로 남기고 끝낸다. 진행 중이 되면 참이다. */
    private boolean start(String environment, Job job) {
        // 거래 자원을 열지 않는 관리 전용 노드는 거래 배포의 준비·전환 확인 대상이 아니다.
        var targets = ledger.targets(environment,true,job.plan().needsGateway());
        if (targets.isEmpty()) {
            ledger.finish(job.id(), JobState.FAILED, "NO_TARGET");
            return false;
        }
        var active = releases.active(environment);
        if ((job.plan().cause() == DeploymentPlan.Cause.APPLY || job.plan().cause()==DeploymentPlan.Cause.SAVE)
                && (job.plan().base()==null || !active.release().equals(job.plan().base())
                && ledger.referencesChanged(job.plan(), active.release()))) {
            ledger.finish(job.id(), JobState.FAILED, "BASE_CHANGED");
            return false;
        }
        var opened = releases.open(environment, active.release(), changes(job.plan()));
        var limits=DeploymentPolicy.read(db,environment);
        ledger.begin(job.id(),job.plan().opened(active.release(),active.generation(),opened.release()).timed(limits),
                opened.digest(),targets,limits.prepareSeconds());
        wake(environment);
        return true;
    }

    /** 진행 중인 작업을 판정한다. 작업이 끝나 다음 작업을 볼 수 있으면 참이다. */
    private boolean progress(String environment, Job job) {
        var active = releases.active(environment);
        var results = ledger.results(job.id());
        // 전환 직전 기동 교체·제외·기한 경합을 잠금 안에서 다시 확인한다.
        if (job.plan().mode()==DeploymentPolicy.Mode.ROLLING
                || !active.release().equals(job.plan().release()) && results.stream().allMatch(r->r.state()==NodeResult.RUNNING)) {
            ledger.lockTargets(job.id());
            job=ledger.running(environment).orElseThrow();
            results=ledger.results(job.id());
        }
        if (job.plan().mode()==DeploymentPolicy.Mode.ROLLING) {
            var limits=job.plan().policy();
            new RollingDeployment(db,ledger,releases).advance(environment,job,active,results,
                    limits.prepareSeconds(),limits.confirmSeconds());
            return false;
        }
        return active.release().equals(job.plan().release()) ? confirm(job, results) : prepare(environment, job, active, results);
    }

    private boolean prepare(String environment, Job job, Active active, List<Result> results) {
        var failed = results.stream().filter(result -> result.state() == NodeResult.FAILED).findFirst().orElse(null);
        boolean ready = !results.isEmpty() && results.stream().allMatch(result -> result.state() == NodeResult.RUNNING);
        boolean lost = results.isEmpty() || results.stream().anyMatch(value -> value.gone());
        boolean insufficient=ready && !lost && !job.expired() && !ledger.enough(environment,job);
        if (ready && !lost && !job.expired() && !insufficient) {
            releases.activate(environment, active, job.plan().release(), changes(job.plan()));
            ledger.extend(job.id(),job.plan().policy()==null ? DeploymentPolicy.read(db,environment).confirmSeconds()
                    : job.plan().policy().confirmSeconds());
            wake(environment);
            return false;
        }
        if (failed == null && !lost && !job.expired() && !insufficient) {
            return false;
        }
        // 하나라도 준비하지 못하면 아무도 바꾸지 않는다. 저장된 변경은 적용 대기로 남는다.
        ledger.abandon(job.id(), NodeResult.PENDING, NodeResult.TIMEOUT, "NOT_PREPARED");
        ledger.abandon(job.id(), NodeResult.RUNNING, NodeResult.FAILED, "CANCELLED");
        releases.state(job.plan().release(), ReleaseState.FAILED);
        ledger.finish(job.id(), JobState.FAILED, insufficient ? "MINIMUM_NOT_READY" : failed != null ? failed.reason() : lost ? "NODE_LOST" : "TIMEOUT");
        return true;
    }

    private boolean confirm(Job job, List<Result> results) {
        var states = results.stream().map(value -> value.state()).collect(Collectors.toSet());
        if (states.equals(Set.of(NodeResult.SUCCESS))) {
            if (job.plan().cause()==DeploymentPlan.Cause.RETRY && DeploymentConfirmation.settled(db,job.id()))
                releases.state(job.plan().release(),ReleaseState.ACTIVE);
            ledger.finish(job.id(), JobState.SUCCESS, null);
            return true;
        }
        if (job.plan().cause()==DeploymentPlan.Cause.NODE_RESYNC && states.equals(Set.of(NodeResult.FAILED))) {
            ledger.finish(job.id(),JobState.FAILED,results.getFirst().reason());
            return true;
        }
        boolean open = results.stream().anyMatch(result -> result.state() == NodeResult.RUNNING && !result.gone());
        if (open && !job.expired()) {
            return false;
        }
        // 운영 버전은 이미 바뀌었다. 답하지 않은 대상은 실패로 단정하지 않고, 돌아오면 주기 대조로 따라온다.
        ledger.abandon(job.id(), NodeResult.RUNNING, NodeResult.UNKNOWN, "NOT_CONFIRMED");
        if (job.plan().cause()!=DeploymentPlan.Cause.NODE_RESYNC) releases.state(job.plan().release(), ReleaseState.PARTIAL);
        ledger.finish(job.id(), JobState.PARTIAL, "NOT_CONFIRMED");
        return true;
    }

    private static List<ReleaseStore.Change> changes(DeploymentPlan plan) {
        return plan.changes().stream()
                .<ReleaseStore.Change>map(change -> new ReleaseStore.Change(change.object(), change.version(), change.menu())).toList();
    }
}
