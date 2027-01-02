package io.utililabs.jag.configuration;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.configuration.deployment.DeploymentPlan;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.revision.RevisionStore.Head;
import io.utililabs.jag.configuration.revision.RevisionStore.ObjectState;
import io.utililabs.jag.configuration.revision.VersionState;
import io.utililabs.jag.configuration.snapshot.SnapshotCompiler;
import io.utililabs.jag.shared.FieldFailure;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;

/**
 * 업무 모듈이 설정을 저장하는 유일한 창구다. 단건 저장, 엑셀, 이관이 같은 검증과 저장을 쓴다.
 * {@link io.utililabs.jag.shared.ManagementGuard}의 변경 트랜잭션 안에서만 부르며 권한 확인과 감사 기록은 호출자가 맡는다.
 *
 * <p>저장하기 전에 현재 운영 구성에 이번 변경만 더한 전체 구성을 계산해 본다. 하나라도 동작할 수 없는 설정이 생기면
 * 그 대상과 이유를 알리고 아무것도 저장하지 않는다. 다른 사람이 아직 적용하지 않은 변경은 섞지 않는다.
 */
public final class ConfigurationAuthority {
    private final RevisionStore revisions;
    private final ReleaseStore releases;
    private final ReleaseReader reader;
    private final SnapshotCompiler compiler;
    private final ActiveConfiguration active;
    private final ActivationCoordinator coordinator;

    ConfigurationAuthority(RevisionStore revisions, ReleaseStore releases, ReleaseReader reader, SnapshotCompiler compiler,
                           ActiveConfiguration active, ActivationCoordinator coordinator) {
        this.revisions = revisions;
        this.releases = releases;
        this.reader = reader;
        this.compiler = compiler;
        this.active = active;
        this.coordinator = coordinator;
    }

    /** 공통 조회 가드 안에서 사용한다. 승인·저장 대기인 다른 사람의 값은 이관 원본이 아니다. */
    public ConfigurationSnapshot operating(ManagementActor actor) {
        var pointer=releases.active(actor.environment());
        var snapshot=base(pointer);
        // 관리 노드가 최신 세대를 적재하기 전에도 참조 기본값은 같은 운영본에서 계산한다.
        return snapshot.previous(CodeBook.class).isPresent() ? snapshot :
                verified(snapshot,snapshot.items()).released(pointer.release(),pointer.generation());
    }

    /** 작성 화면의 최신 버전이다. 원문을 반환하기 전에 대상의 조회 권한을 확인한다. */
    public <T extends ConfigurationDocument> ConfigurationItem<T> latest(ManagementActor actor,
                                                                          ConfigurationType<T> type, String code) {
        var item = reader.latest(actor.environment(),type,code).orElseThrow(SafeFailure::missing);
        actor.requireObject(type.menu() + ":view",item.id());
        return item;
    }

    /** 참조된 설정 전부를 볼 수 있을 때만 최신 버전과 결재 종료 여부를 반환한다. */
    public <T extends ConfigurationDocument> Map<String,ConfigurationHead<T>> heads(
            ManagementActor actor,ConfigurationType<T> type,java.util.Set<String> codes) {
        // 이전 운영본과 반려된 신청의 참조가 전부 다를 수 있다. 입력 묶음 상한은 별도로 유지한다.
        if (codes.size()>2*ConfigurationBatch.MAX_OBJECTS) throw SafeFailure.conflict();
        var rows=reader.heads(actor.environment(),type,codes);
        if (rows.size()!=codes.size()) throw SafeFailure.missing();
        var result=new HashMap<String,ConfigurationHead<T>>();
        for (var row:rows) {
            actor.requireObject(type.menu()+":view",row.latest().id());
            result.put(row.latest().code(),row);
        }
        return Map.copyOf(result);
    }

    /** 고정 ID의 첫 등록과 기존본 편집을 구별한다. 미등록이어도 신규 대상 조회 권한을 확인한다. */
    public <T extends ConfigurationDocument> java.util.Optional<ConfigurationItem<T>> findLatest(
            ManagementActor actor,ConfigurationType<T> type,String code) {
        var item=reader.latest(actor.environment(),type,code);
        actor.requireObject(type.menu()+":view",item.map(value->value.id()).orElse(null));
        return item;
    }

    /** 저장 전 검증을 마친 문서의 요약값과 운영 세대다. 저장 권한이나 성공을 뜻하지 않는다. */
    public record Validation(String digest, long generation) {}

    /** 등록·수정 후보만 현재 구성에 대입한다. 버전 생성·노드 적용·외부 통신은 하지 않는다. */
    public <T extends ConfigurationDocument> Validation validate(ManagementActor actor, ConfigurationChange<T> change) {
        var type = change.type();
        if (type.approval() || change.document() == null) throw SafeFailure.forbidden();
        var existing = change.revision()==null ? null : latest(actor,type,change.code());
        actor.requireObject(type.menu()+":edit", existing == null ? null : existing.id());
        if (existing != null) RowRevision.require(existing.revision(),change.revision());
        else if (revisions.exists(actor.environment(),type.kind(),change.code())) {
            throw SafeFailure.conflict("CONFIG.ID_TAKEN", "이미 등록되었거나 폐기된 ID입니다.");
        }
        var pointer = releases.active(actor.environment());
        var current = base(pointer);
        var items = new HashMap<>(current.items());
        var id = existing == null ? UUID.randomUUID() : existing.id();
        var digest = revisions.digest(type, change.document(), change.secret());
        items.put(id, new ConfigurationItem<>(id, UUID.randomUUID(), existing == null ? 1 : existing.revision()+1,
                type,change.code(),change.requiredDocument(),change.secret(),digest));
        verified(current,items);
        return new Validation(digest,pointer.generation());
    }

    /** 저장 트랜잭션에서 검증 뒤의 문서 변조와 운영 세대 변경을 막는다. 전체 검증은 적용 직전에도 실행한다. */
    public void requireValidated(ManagementActor actor, ConfigurationChange<?> change, Validation confirmed) {
        if (confirmed == null || releases.lock(actor.environment()).generation()!=confirmed.generation()
                || !revisions.digest(change.type(),change.document(),change.secret()).equals(confirmed.digest())) {
            throw SafeFailure.conflict("CONFIG.VALIDATION_CHANGED","문서 또는 운영 설정이 변경됐습니다. 다시 검증하세요.");
        }
    }

    /** 영향 확인 시점의 운영 세대와 이 계정에 표시할 수 있는 거래만 전달한다. */
    public record Impact(long generation, List<String> trades, boolean more) {}

    /** 확인창에서는 읽기 전용으로, 저장 직전에는 환경을 잠근 상태로 같은 범위를 계산한다. */
    public Impact impact(ManagementActor actor, ConfigurationItem<?> item, Long confirmedGeneration) {
        actor.requireObject(item.type().menu() + ":view", item.id());
        var pointer = confirmedGeneration == null ? releases.active(actor.environment()) : releases.lock(actor.environment());
        if (confirmedGeneration != null && confirmedGeneration.longValue() != pointer.generation()) {
            throw SafeFailure.conflict("CONFIG.IMPACT_CHANGED", "적용 구성이 바뀌었습니다. 영향 거래를 다시 확인하세요.");
        }
        var scope = actor.scope("apis:view");
        var visible = CandidateGraph.impacted(base(pointer), List.of(item.id())).stream()
                .filter(trade -> scope.allows(trade.id())).map(element -> element.code()).sorted().limit(101).toList();
        return new Impact(pointer.generation(), visible.stream().limit(100).toList(), visible.size()>100);
    }

    /**
     * 관리 메뉴의 변경을 저장하고 바로 적용을 요청한다. 전부 저장하거나 전부 거절한다.
     *
     * @param reason 사유를 받는 작업이면 요청자가 적은 사유, 아니면 null
     */
    public Receipt apply(ManagementActor actor, String reason, List<? extends ConfigurationChange<?>> changes) {
        return apply(actor,reason,changes,false);
    }

    /** 이미 사용 중지가 승인·적용된 설정 한 건의 폐기만 받는다. 신규·수정 문서는 이 경로를 쓸 수 없다. */
    public Receipt retireApplied(ManagementActor actor,String reason,ConfigurationItem<?> item) {
        if (item.document().enabled() || reason==null || reason.isBlank() || reason.length()>500
                || reason.codePoints().anyMatch(Character::isISOControl)) throw SafeFailure.conflict();
        actor.requireObject(item.type().menu()+":view",item.id());
        actor.requireObject(item.type().menu()+":delete",item.id());
        return apply(actor,reason,List.of(ConfigurationChange.retire(item.type(),item.code(),item.revision())),true);
    }

    private Receipt apply(ManagementActor actor,String reason,List<? extends ConfigurationChange<?>> changes,boolean retirement) {
        String environment = actor.environment();
        // 엑셀과 이관에서 같은 대상을 두 번 변경하면 마지막 행이 앞선 행을 덮어쓸 수 있다.
        record Key(ConfigurationKind kind, String code) {}
        var keys = new HashSet<Key>();
        // 두 순회 사이에 호출자가 원본을 바꾸더라도 중복 검사와 저장 대상은 같다.
        List<ConfigurationChange<?>> checked = List.copyOf(changes);
        for (var change : checked) {
            if (!keys.add(new Key(change.type().kind(), change.code()))) {
                throw SafeFailure.rejected("CONFIG.DUPLICATE", "한 요청에서 같은 설정을 두 번 변경할 수 없습니다.");
            }
        }
        var pointer = releases.lock(environment);
        var base = base(pointer);
        var items = new HashMap<>(base.items());
        var planned = new ArrayList<DeploymentPlan.Change>();
        var saved = new ArrayList<Saved>();
        for (var change : checked) {
            if (change.type().approval() && (!retirement || change.document()!=null)) {
                throw new IllegalArgumentException("승인 대상 설정은 바로 적용할 수 없습니다: " + change.type().kind());
            }
            saved.add(change.document() == null ? retire(actor, change, items, planned) : store(actor, change, items, planned));
        }
        if (planned.isEmpty()) {
            return new Receipt(saved, null);
        }
        var next = verified(base, items);
        for (var change : planned) {
            if (change.version() != null) {
                link(next, next.items().get(change.object()));
            }
        }
        // 초안이나 미적용 버전은 제외하고 운영 거래를 기준으로 재승인 대상을 한 번만 계산한다.
        var trades = CandidateGraph.impacted(base, next, planned.stream().map(value -> value.object()).toList());
        var plan=DeploymentPlan.waiting(DeploymentPlan.Cause.SAVE,reason,planned);
        // 저장과 동기화가 별도 위임된 경우 파일·이관도 전건을 함께 보류한다.
        var channels=planned.stream().filter(c->c.kind()==ConfigurationKind.ALERT_CHANNEL).map(c->c.code()).toList();
        if (!ReferenceAccess.canSyncOwners(actor,base,channels) || !planned.stream().allMatch(c->actor.scope(c.menu()+":view").allows(c.object())
                && actor.scope(c.menu()+":sync").allows(c.object()))) {
            return new Receipt(saved,null,coordinator.defer(environment,actor.userId(),plan,trades));
        }
        return new Receipt(saved,coordinator.managed(environment,actor.userId(),plan,trades));
    }

    /** 이 인스턴스가 운영 버전을 쓰고 있으면 메모리의 구성을 그대로 쓰고, 방금 바뀌었으면 달라진 항목만 더 읽는다. */
    ConfigurationSnapshot base(ReleaseStore.Active pointer) {
        var current = active.current();
        return pointer.release().equals(current.release()) ? current
                : new ConfigurationSnapshot(reader.items(pointer.release(), current.items()), Map.of());
    }

    private <T extends ConfigurationDocument> Saved store(ManagementActor actor, ConfigurationChange<T> change,
                                                         Map<UUID, ConfigurationItem<?>> items, List<DeploymentPlan.Change> planned) {
        var type = change.type();
        var document = java.util.Objects.requireNonNull(change.document());
        ConfigurationItem<T> item;
        if (change.revision() == null) {
            UUID object = revisions.register(actor.environment(), type.kind(), change.code(), actor.userId())
                    .orElseThrow(() -> SafeFailure.conflict("CONFIG.ID_TAKEN", "이미 등록되었거나 폐기된 ID입니다."));
            item = revisions.append(type, object, change.code(), 1, document, change.secret(), VersionState.APPROVED, actor.userId());
        } else {
            var head = head(actor, change);
            String digest = revisions.digest(type, document, change.secret());
            if (!digest.equals(head.digest()) || head.stage()==VersionState.REJECTED || head.stage()==VersionState.WITHDRAWN) {
                item = revisions.append(type, head.object(), change.code(), head.revision() + 1, document, change.secret(),
                        VersionState.APPROVED, actor.userId());
            } else if (head.version().equals(head.active())) {
                return new Saved(change.code(), head.revision(), false);
            } else {
                // 내용은 같지만 이전 적용이 실패해 남아 있던 버전이다. 새 버전을 만들지 않고 다시 적용한다.
                item = new ConfigurationItem<>(head.object(), head.version(), head.revision(), type, change.code(), document,
                        change.secret(), digest);
            }
        }
        items.put(item.id(), item);
        planned.add(new DeploymentPlan.Change(item.id(), item.version(), type.kind(), change.code(), document.name(),
                type.menu(), type.gateway()));
        return new Saved(change.code(), item.revision(), true);
    }

    /** 사용 중지가 적용되고 아무도 쓰지 않는 설정만 폐기한다. 한 번도 적용하지 않은 설정은 적용 작업 없이 거둔다. */
    private Saved retire(ManagementActor actor, ConfigurationChange<?> change, Map<UUID, ConfigurationItem<?>> items,
                         List<DeploymentPlan.Change> planned) {
        var head = head(actor, change);
        var current = items.get(head.object());
        actor.requireObject(change.type().menu()+":view",head.object());
        actor.requireObject(change.type().menu()+":delete",head.object());
        if (current!=null && (!head.version().equals(current.version()) || !current.version().equals(head.active())))
            throw SafeFailure.conflict();
        if (current==null && change.type().approval()) throw SafeFailure.conflict();
        if (current == null) {
            revisions.move(head.version(), List.<VersionState>of(VersionState.values()), VersionState.WITHDRAWN, actor.userId());
            revisions.discard(head.object(), actor.userId());
            return new Saved(change.code(), head.revision(), true);
        }
        if (current.document().enabled()) {
            throw SafeFailure.rejected("CONFIG.ENABLED", "사용 중지를 적용한 뒤 삭제할 수 있습니다.");
        }
        var users = items.values().stream().filter(item -> item.document().links().stream()
                .anyMatch(link -> link.kind() == change.type().kind() && link.code().equals(change.code())))
                .map(element -> element.code()).sorted().toList();
        if (!users.isEmpty()) {
            throw SafeFailure.rejected("CONFIG.IN_USE", "다른 설정이 사용하고 있습니다: " + String.join(", ", users.stream().limit(5).toList())
                    + (users.size() > 5 ? " 외 " + (users.size() - 5) + "건" : ""));
        }
        items.remove(head.object());
        planned.add(new DeploymentPlan.Change(head.object(), null, change.type().kind(), change.code(),
                current.document().name(), change.type().menu(), change.type().gateway(),current.version()));
        return new Saved(change.code(), head.revision(), true);
    }

    private Head head(ManagementActor actor, ConfigurationChange<?> change) {
        var head = revisions.lock(actor.environment(), change.type().kind(), change.code()).orElseThrow(SafeFailure::missing);
        if (head.state() == ObjectState.RETIRED) {
            throw SafeFailure.missing();
        }
        RowRevision.require(head.revision(), change.revision());
        if (head.stage()==VersionState.SUBMITTED || head.stage()==VersionState.APPROVED
                && !head.version().equals(head.active()) && revisions.bundled(head.version())) {
            throw SafeFailure.conflict("CONFIG.BATCH_PENDING","대상에 미처리 후보가 있습니다. 기존 후보를 먼저 처리하세요.");
        }
        return head;
    }

    ConfigurationSnapshot verified(ConfigurationSnapshot base, Map<UUID, ConfigurationItem<?>> items) {
        try {
            var next = compiler.compile(base, items);
            requireExistingAdapterLinks(base,next);
            return next;
        } catch (ConfigurationRejected rejected) {
            throw new SafeFailure(SafeFailure.Kind.REJECTED, "CONFIG.REFERENCE", "이 변경을 적용하면 동작할 수 없는 설정이 있습니다.",
                    rejected.problems().stream()
                            .<FieldFailure>map(problem -> new FieldFailure(problem.kind() == null ? "" : problem.kind().name(), problem.code(),
                                    problem.message())).toList());
        }
    }

    // 중지는 기존 연결을 보존한다. 단건·일괄·이관에서 중지된 대상과 새 연결을 만드는 것은 허용하지 않는다.
    private static void requireExistingAdapterLinks(ConfigurationSnapshot base, ConfigurationSnapshot next) {
        for (var item:next.items().values()) {
            if (item.type().kind()!=ConfigurationKind.TRADE) continue;
            var before=base.items().get(item.id());
            if (before!=null && before.version().equals(item.version())) continue;
            for (var link:item.document().links()) {
                if (link.kind()!=ConfigurationKind.ADAPTER) continue;
                var adapter=next.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
                if (adapter.document().enabled()) continue;
                if (before==null || !before.document().links().contains(link))
                    throw SafeFailure.invalid("document","중지된 Adapter에는 새 거래 경로를 연결할 수 없습니다.");
            }
        }
    }

    /** 새로 저장한 버전의 참조만 기록한다. 다시 적용하는 버전은 처음 저장할 때 이미 기록했다. */
    void link(ConfigurationSnapshot next, ConfigurationItem<?> item) {
        if (revisions.linked(item.version())) {
            return;
        }
        for (var link : item.document().links()) {
            var target = next.find(link.kind(), link.code()).orElseThrow();
            revisions.link(item.version(), link, target.id(), target.version());
        }
    }

    /**
     * 저장 결과다. 저장과 적용은 다르다. 적용 결과는 deployment로 다시 조회한다.
     *
     * @param items 요청한 순서의 대상별 결과
     * @param deployment 요청한 적용 작업. 바뀐 내용이 없으면 null이다
     */
    public record Receipt(List<Saved> items, UUID deployment, UUID approval) {
        /** 결재 신청이 없는 일반 저장은 배포 번호만 전달한다. */
        public Receipt(List<Saved> items, UUID deployment) { this(items,deployment,null); }
        /** 목록은 호출 이후 바뀌지 않게 복사한다. */
        public Receipt {
            items = List.copyOf(items);
        }

        /** 실제로 바뀐 대상이 있는지 알려 준다. */
        public boolean changed() {
            return items.stream().anyMatch(value -> value.changed());
        }
    }

    /** 대상 하나의 저장 결과다. changed가 거짓이면 이미 적용된 내용과 같아 저장하지 않았다. */
    public record Saved(String code, long revision, boolean changed) {}
}
