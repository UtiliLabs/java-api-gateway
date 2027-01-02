package io.utililabs.jag.configuration;

import io.utililabs.jag.configuration.DeploymentPolicy.Mode;
import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.configuration.deployment.DeploymentPlan;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.revision.VersionState;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 승인용 후보를 운영 구성과 분리한다. 관리 가드 트랜잭션에서 환경 포인터를 먼저 잠근 뒤 호출한다. */
public final class CandidateAuthority {
    private final DocumentCodec codec;
    private final JdbcClient db;
    private final ConfigurationAuthority authority;
    private final RevisionStore revisions;
    private final ReleaseStore releases;
    private final ReleaseReader reader;
    private final ActivationCoordinator coordinator;

    CandidateAuthority(JdbcClient db, ConfigurationAuthority authority, RevisionStore revisions, ReleaseStore releases,
                       ReleaseReader reader, ActivationCoordinator coordinator, DocumentCodec codec) {
        this.codec = codec;
        this.db = db;
        this.authority = authority;
        this.revisions = revisions;
        this.releases = releases;
        this.reader = reader;
        this.coordinator = coordinator;
    }

    /** 거래처럼 결재 생략 시에도 별도 신청 권한을 요구하는 설정인지 등록된 메뉴에서 판정한다. */
    public boolean requiresRequest(String menu) {
        var types=codec.types().stream().filter(type->type.menu().equals(menu)).toList();
        if (types.isEmpty()) throw SafeFailure.missing();
        return types.stream().anyMatch(type->type.approval());
    }

    /** 상태 변경 결재를 지원하는지와 신청 권한을 항상 요구하는지는 독립이다. */
    public boolean separateStatus(String menu) {
        return codec.types().stream().anyMatch(type->type.menu().equals(menu) && type.separateStatus());
    }

    /** 상태 권한이 없는 저장자의 적용 대기 건만 다시 읽는다. 반려본과 달리 운영본의 하위 상태까지 비교한다. */
    public boolean requiresStatus(String environment,String menu,UUID object,UUID version) {
        return db.sql("""
                SELECT o.object_type,b.schema_version,b.document::text,v.schema_version,v.document::text
                  FROM config_object o JOIN config_version v ON v.object_id=o.object_id
                  LEFT JOIN config_version b ON b.version_id=o.current_version_id AND b.object_id=o.object_id
                 WHERE o.environment=:env AND o.object_id=:object AND v.version_id=:version
                """).param("env",environment).param("object",object).param("version",version)
                .query((row,_)->{
                    var type=codec.type(ConfigurationKind.valueOf(row.getString(1)))
                            .filter(value->value.menu().equals(menu)).orElseThrow(SafeFailure::conflict);
                    if (row.getObject(2)==null) return false;
                    var before=java.util.Objects.requireNonNull(codec.read(type,row.getInt(2),row.getString(3)));
                    var after=java.util.Objects.requireNonNull(codec.read(type,row.getInt(4),row.getString(5)));
                    return after.requiresStatus(before);
                }).single();
    }

    /** 업무 모듈이 보관할 후보의 식별 정보다. 문서와 보호 값은 승인 응답으로 노출하지 않는다. */
    public record Candidate(UUID object, UUID version, long revision, String code, String menu,
                            String digest, List<UUID> dependencies) {
        /** 승인 후 참조 변경을 탐지하도록 정확한 버전 목록을 고정한다. */
        public Candidate {
            dependencies = List.copyOf(dependencies);
        }
    }

    /** 서버가 정한 종류만 허용한다. 승인 모듈은 다른 업무 모듈의 문서 구현을 직접 참조하지 않는다. */
    public ConfigurationType<?> type(ConfigurationKind kind) {
        return codec.type(kind).filter(value -> value.approval()).orElseThrow(SafeFailure::missing);
    }

    /** 등록된 승인 문서의 형식으로만 읽는다. 클라이언트가 클래스나 스키마를 고르지 못한다. */
    public <T extends ConfigurationDocument> T decode(ConfigurationType<T> type, String json) {
        if (type != type(type.kind())) throw SafeFailure.forbidden();
        try {
            return codec.read(type, type.schema(), json);
        } catch (tools.jackson.core.JacksonException | IllegalArgumentException invalid) {
            throw SafeFailure.invalid("document", "등록 항목, 형식, 필수 값과 허용 범위를 확인하세요.");
        }
    }

    /** 신청과 후보를 함께 변경할 때 항상 환경 → 신청 → 후보 순으로 잠근다. */
    public void begin(ManagementActor actor) {
        releases.lock(actor.environment());
    }

    /** 본인의 초안만 갱신한다. 신청을 거둔 뒤 재작성하는 경우에도 새 버전을 생성한다. */
    public <T extends ConfigurationDocument> Candidate draft(ManagementActor actor, ConfigurationChange<T> change) {
        var type = change.type();
        if (change.document() == null || !type.approval()) throw SafeFailure.forbidden();
        var base = authority.base(releases.lock(actor.environment()));
        ReferenceAccess.requireAccess(actor,base,change.requiredDocument());
        UUID object;
        long revision;
        if (change.revision() == null) {
            actor.requireObject(type.menu() + ":edit", null);
            object = revisions.register(actor.environment(), type.kind(), change.code(), actor.userId())
                    .orElseThrow(() -> SafeFailure.conflict("CONFIG.ID_TAKEN", "이미 등록되었거나 폐기된 ID입니다."));
            revision = 1;
        } else {
            var head = lock(actor, type, change.code(), change.revision());
            object = head.object();
            actor.requireObject(type.menu() + ":edit", object);
            var latest = reader.latest(actor.environment(), type, change.code()).orElseThrow(SafeFailure::missing);
            ReferenceAccess.requirePrevious(actor,base,latest);
            // 반려된 변경안과 입력이 같아도 운영본의 사용 상태가 바뀐다면 별도 권한이 필요하다.
            boolean enabled=change.requiredDocument().enabled();
            if (enabled!=latest.document().enabled() || changesUsage(base,object,enabled)) {
                actor.requireObject(type.menu() + ":status", object);
            }
            if (!head.version().equals(head.active())) {
                if (!List.of(VersionState.DRAFT, VersionState.VALIDATED, VersionState.WITHDRAWN, VersionState.REJECTED).contains(head.stage())) {
                    throw stale();
                }
                owner(actor, head.version());
            }
            revision = head.revision() + 1;
        }
        ReferenceAccess.requireAssignments(actor,base,base,change.revision()==null?null:object,change.requiredDocument());
        var saved = revisions.append(type, object, change.code(), revision, change.requiredDocument(), change.secret(),
                VersionState.DRAFT, actor.userId());
        // 작성 시 참조한 운영 버전을 남긴다. 초안의 참조는 운영 스냅샷 계산이나 관리 메뉴 저장에 쓰지 않는다.
        for (var link : saved.document().links()) {
            var target = base.find(link.kind(), link.code()).orElseThrow(() ->
                    SafeFailure.invalid("document", "현재 운영 중인 참조 설정을 선택하세요."));
            if (!ReferenceAccess.assignment(saved.document(),link) && !target.document().selectable(type.kind(),link))
                actor.requireObject(target.type().menu()+":view",target.id());
            revisions.link(saved.version(), link, target.id(), target.version());
        }
        return describe(saved, CandidateGraph.dependencies(base, saved));
    }

    private static boolean changesUsage(ConfigurationSnapshot base,UUID object,boolean enabled) {
        var live=base.items().get(object);
        return live!=null && live.document().enabled()!=enabled;
    }

    /** 작성자·권한·현재 참조를 대조하고 전체 구성을 컴파일한다. 이 동작은 배포를 요청하지 않는다. */
    public Candidate submit(ManagementActor actor, ConfigurationType<?> type, String code, long revision) {
        var base = authority.base(releases.lock(actor.environment()));
        var head = lock(actor, type, code, revision);
        actor.requireObject(type.menu() + ":request", head.object());
        if (!type.approval() || !List.of(VersionState.DRAFT, VersionState.VALIDATED).contains(head.stage())) throw stale();
        owner(actor, head.version());
        var item = reader.latest(actor.environment(), type, code).orElseThrow(SafeFailure::missing);
        ReferenceAccess.requirePrevious(actor,base,item);
        ReferenceAccess.requireAssignments(actor,base,base,head.object(),item.document());
        // 신청 회수 뒤 직접 재신청하는 경로도 저장 때와 같은 상태 변경 권한을 요구한다.
        if (changesUsage(base,head.object(),item.document().enabled())) {
            actor.requireObject(type.menu()+":status",head.object());
        }
        // 철회한 신청의 참조 이력을 덮어쓰지 않는다.
        var previous = db.sql("""
                SELECT EXISTS (SELECT 1 FROM approval_request WHERE target_version_id=:version)
                    OR EXISTS (SELECT 1 FROM config_reference edge JOIN config_object target USING(object_id)
                        WHERE edge.from_version_id=:version AND edge.to_version_id IS DISTINCT FROM target.current_version_id)
                """).param("version", item.version()).query(Boolean.class).single();
        var submittedFrom=head.stage();
        if (previous) {
            submittedFrom=VersionState.DRAFT;
            item=copy(item,actor.userId(),submittedFrom);
        }
        var items = new HashMap<>(base.items());
        items.put(item.id(), item);
        var next = authority.verified(base, items);
        authority.link(next, item);
        move(actor, item.version(), submittedFrom, VersionState.SUBMITTED);
        return describe(item, CandidateGraph.dependencies(next, item));
    }

    /** 신청한 이력이 없고 어디에도 쓰이지 않은 본인의 새 초안만 폐기한다. 이전 신청과 버전 기록은 삭제하지 않는다. */
    public UUID discard(ManagementActor actor, ConfigurationType<?> type, String code, long revision) {
        releases.lock(actor.environment());
        var head = lock(actor, type, code, revision);
        actor.requireObject(type.menu() + ":delete-draft", head.object());
        owner(actor, head.version());
        if (head.active() != null || head.stage() != VersionState.DRAFT || !type.approval()
                || db.sql("""
                    SELECT EXISTS (SELECT 1 FROM config_reference WHERE object_id=:id)
                        OR EXISTS (SELECT 1 FROM approval_request a JOIN config_version v
                                    ON v.version_id=a.target_version_id WHERE v.object_id=:id)
                    """).param("id", head.object()).query(Boolean.class).single()) throw stale();
        move(actor, head.version(), VersionState.DRAFT, VersionState.WITHDRAWN);
        revisions.discard(head.object(), actor.userId());
        return head.object();
    }

    /** 승인 결정은 적용 요청과 구분한다. 신청 철회 시에만 같은 내용을 편집 가능한 초안으로 돌린다. */
    public enum Decision { APPROVE, REJECT, WITHDRAW, SYSTEM }

    /** 동일 환경의 최신 신청만 결정할 수 있다. 거절·철회는 참조가 바뀐 신청도 정리할 수 있다. */
    public void decide(ManagementActor actor, ConfigurationType<?> type, Candidate expected, Decision decision) {
        var base = authority.base(releases.lock(actor.environment()));
        var head = lock(actor, type, expected.code(), expected.revision());
        requireSame(head, expected, VersionState.SUBMITTED);
        if (!type.approval() || !type.menu().equals(expected.menu())) throw SafeFailure.forbidden();
        if (decision == Decision.WITHDRAW) {
            actor.requireObject(type.menu() + ":request", head.object());
            owner(actor, head.version());
        }
        else if (decision == Decision.SYSTEM) {
            actor.requireObject(type.menu() + ":request", head.object());
            owner(actor, head.version());
            if (ActionApproval.candidate(db,expected,separateStatus(expected.menu()),key -> ActionApproval.resolve(db,actor,key,head.object())).required())
                throw SafeFailure.forbidden();
        } else actor.requireObject(type.menu() + ":approve", head.object());
        if (decision == Decision.APPROVE || decision == Decision.SYSTEM) checked(actor, type, expected, base);
        move(actor, head.version(), VersionState.SUBMITTED, switch (decision) {
            case APPROVE, SYSTEM -> VersionState.APPROVED;
            case REJECT -> VersionState.REJECTED;
            case WITHDRAW -> VersionState.DRAFT;
        });
    }

    /** 적용 확인창과 실제 접수에서 같은 방식으로 최신 후보와 현재 운영 참조를 대조한다. */
    public Candidate preview(ManagementActor actor, ConfigurationType<?> type, Candidate expected) {
        actor.requireObject(type.menu() + ":sync", expected.object());
        var base = authority.base(releases.active(actor.environment()));
        var item = reader.latest(actor.environment(), type, expected.code()).orElseThrow(SafeFailure::missing);
        if (!type.approval() || !describe(item, expected.dependencies()).equals(expected)
                || base.items().containsKey(item.id()) && base.items().get(item.id()).version().equals(item.version())) {
            throw stale();
        }
        var items = new HashMap<>(base.items());
        items.put(item.id(), item);
        return describe(item, CandidateGraph.dependencies(authority.verified(base, items), item));
    }

    /** 원 승인과 당시 문서는 보존한다. 확인한 참조가 또 바뀌면 새 신청도 남기지 않는다. */
    public Candidate renew(ManagementActor actor, ConfigurationType<?> type, Candidate expected,
                           List<UUID> confirmed, UUID applicant, boolean policyChanged) {
        var base = authority.base(releases.lock(actor.environment()));
        var head = lock(actor, type, expected.code(), expected.revision());
        requireSame(head, expected, VersionState.APPROVED);
        var current = preview(actor, type, expected);
        if ((!policyChanged && current.equals(expected)) || !current.dependencies().equals(confirmed)) throw stale();
        var source = reader.latest(actor.environment(), type, expected.code()).orElseThrow(SafeFailure::missing);
        // 원 신청자가 새 승인 대기 건도 조회·철회할 수 있게 작성자를 유지한다. 실행자는 감사에 따로 기록한다.
        var saved = copy(source, applicant, VersionState.SUBMITTED);
        var items = new HashMap<>(base.items());
        items.put(saved.id(), saved);
        var next = authority.verified(base, items);
        authority.link(next, saved);
        return describe(saved, CandidateGraph.dependencies(next, saved));
    }

    private <T extends ConfigurationDocument> ConfigurationItem<T> copy(ConfigurationItem<T> source, UUID applicant,
                                                                        VersionState state) {
        return revisions.append(source.type(), source.id(), source.code(), source.revision() + 1, source.document(),
                source.secret(), state, applicant);
    }

    /** 승인 근거를 확인한 업무 서비스만 사용한다. 승인된 최신 버전을 다시 검증하고 기존 동기화 작업에 넘긴다. */
    public UUID apply(ManagementActor actor, ConfigurationType<?> type, Candidate expected, String reason) {
        return apply(actor,type,expected,reason,Mode.ALL);
    }

    /** 승인 갱신을 거친 단건의 적용 방식도 다시 검사한다. */
    public UUID apply(ManagementActor actor, ConfigurationType<?> type, Candidate expected, String reason,Mode mode) {
        var base = authority.base(releases.lock(actor.environment()));
        var head = lock(actor, type, expected.code(), expected.revision());
        requireSame(head, expected, VersionState.APPROVED);
        if (!type.approval() || !expected.menu().equals(type.menu())) throw SafeFailure.forbidden();
        actor.requireObject(type.menu() + ":sync", head.object());
        if (head.version().equals(head.active())) throw stale();
        var item = checked(actor, type, expected, base);
        requireMode(item,mode);
        var plan = new DeploymentPlan.Change(item.id(), item.version(), type.kind(), item.code(),
                item.document().name(), type.menu(), type.gateway());
        return coordinator.request(actor.environment(), actor.userId(),
                new DeploymentPlan(DeploymentPlan.Cause.APPLY,reason,List.<DeploymentPlan.Change>of(plan),null,null,null,mode), null);
    }

    /** 묶음 신청을 한 트랜잭션에서 결정하고 운영 그룹 권한상 자동 동기화가 가능한지 반환한다. */
    public boolean decideGroup(ManagementActor actor,List<Candidate> members,Decision decision) {
        var base = authority.base(releases.lock(actor.environment()));
        var items = group(actor,members,decision,true,base);
        if ((decision==Decision.APPROVE || decision==Decision.SYSTEM) && !refresh(base,items).equals(members)) throw stale();
        var target = switch (decision) {
            case APPROVE, SYSTEM -> VersionState.APPROVED;
            case REJECT -> VersionState.REJECTED;
            case WITHDRAW -> VersionState.WITHDRAWN;
        };
        for (var item : items) move(actor,item.version(),VersionState.SUBMITTED,target);
        return target==VersionState.APPROVED && canSyncOwners(actor,base,items);
    }

    private static boolean canSyncOwners(ManagementActor actor,ConfigurationSnapshot base,List<ConfigurationItem<?>> items) {
        var channels=items.stream().filter(i->i.type().kind()==ConfigurationKind.ALERT_CHANNEL).map(i->i.code()).toList();
        return ReferenceAccess.canSyncOwners(actor,base,channels);
    }

    /** 묶음 내부 참조는 파일의 후보 버전으로, 외부 참조는 최신 운영 버전으로 해석한다. */
    public List<Candidate> previewGroup(ManagementActor actor,List<Candidate> members) {
        var base=authority.base(releases.active(actor.environment()));
        return refresh(base,group(actor,members,null,false,base));
    }

    /** 변경된 참조를 확인한 묶음은 전체 버전을 함께 복제하고 참조도 새 번호로 연결한다. */
    public List<Candidate> renewGroup(ManagementActor actor,List<Candidate> members,List<Candidate> confirmed,UUID applicant,boolean policyChanged) {
        var base = authority.base(releases.lock(actor.environment()));
        var original = group(actor,members,null,true,base);
        if ((!policyChanged && members.equals(confirmed)) || !refresh(base,original).equals(confirmed)) throw stale();
        var copies = new java.util.ArrayList<ConfigurationItem<?>>();
        for (var item : original) copies.add(copy(item,applicant,VersionState.SUBMITTED));
        var next = combine(base,copies);
        for (var item : copies) authority.link(next,item);
        return describeGroup(next,copies);
    }

    /** 승인한 묶음을 하나의 작업으로만 접수한다. 일부 항목의 적용 실패는 전건에 영향을 준다. */
    public UUID applyGroup(ManagementActor actor,List<Candidate> members,String reason) {
        return applyGroup(actor,members,reason,Mode.ALL);
    }

    private static void requireMode(ConfigurationItem<?> item,Mode mode) {
        if (mode!=Mode.ROLLING) return;
        var reason=PendingConfiguration.rollingBlocker(item.type().kind(),!item.document().enabled());
        if (reason!=null) throw SafeFailure.conflict("ROLLING_NOT_ALLOWED",item.code()+" · "+reason);
    }

    /** 승인 갱신 때도 전체 변경의 순차 전환 가능 여부를 다시 확인한다. */
    public UUID applyGroup(ManagementActor actor,List<Candidate> members,String reason,Mode mode) {
        var base = authority.base(releases.lock(actor.environment()));
        var items = group(actor,members,null,true,base);
        if (!refresh(base,items).equals(members)) throw stale();
        items.forEach(item->requireMode(item,mode));
        var changes = items.stream().<DeploymentPlan.Change>map(item -> new DeploymentPlan.Change(item.id(),item.version(),
                item.type().kind(),item.code(),item.document().name(),item.type().menu(),item.type().gateway())).toList();
        return coordinator.request(actor.environment(),actor.userId(),
                new DeploymentPlan(DeploymentPlan.Cause.APPLY,reason,changes,null,null,null,mode),null);
    }

    private List<ConfigurationItem<?>> group(ManagementActor actor,List<Candidate> members,Decision decision,boolean lock,ConfigurationSnapshot base) {
        if (members.isEmpty() || members.size()>ConfigurationBatch.MAX_OBJECTS || members.stream().map(value -> value.object()).distinct().count()!=members.size()) {
            throw stale();
        }
        var items = new java.util.ArrayList<ConfigurationItem<?>>();
        var governed = ActionApproval.menus(db);
        var rules=decision==Decision.SYSTEM ? ActionApproval.candidates(db,actor,members,governed,this::separateStatus)
                : Map.<UUID,ActionApproval>of();
        // 같은 메뉴가 여러 유형을 관리할 수 있으므로 대상 객체의 실제 유형을 한 번에 확인한다.
        var kinds=new HashMap<UUID,ConfigurationKind>();
        db.sql("SELECT object_id,object_type FROM config_object WHERE environment=:env AND object_id IN (:ids)")
                .param("env",actor.environment()).param("ids",members.stream().map(member->member.object()).toList())
                .query((org.springframework.jdbc.core.RowCallbackHandler) row->kinds.put(
                        io.utililabs.jag.shared.JdbcRows.required(row,"object_id",UUID.class),
                        ConfigurationKind.valueOf(row.getString("object_type"))));
        for (var member : members) {
            var type = codec.type(kinds.get(member.object())).filter(t->t.menu().equals(member.menu())).orElseThrow(SafeFailure::missing);
            boolean approval = type.approval() || governed.contains(type.menu());
            String action;
            if (decision==null) action=":sync";
            else if (!approval) action=":view";
            else action=switch (decision) {
                case WITHDRAW -> ":request";
                case SYSTEM -> type.approval() ? ":request" : ":edit";
                case APPROVE, REJECT -> ":approve";
            };
            actor.requireObject(type.menu()+action,member.object());
            if (lock) {
                var head = lock(actor,type,member.code(),member.revision());
                requireSame(head,member,decision==null ? VersionState.APPROVED : VersionState.SUBMITTED);
                if (head.version().equals(head.active())) throw stale();
                if (decision==Decision.WITHDRAW || decision==Decision.SYSTEM) owner(actor,member.version());
                if (decision==Decision.SYSTEM && approval
                        && (!rules.containsKey(member.version()) || rules.get(member.version()).required()))
                    throw SafeFailure.forbidden();
            }
            var item = reader.latest(actor.environment(),type,member.code()).orElseThrow(SafeFailure::missing);
            // 채널의 보호 값은 버전 요약값에 포함하고 결재 화면으로는 내보내지 않는다.
            if (!describe(item,member.dependencies()).equals(member)
                    || item.secret()!=null && type.kind()!=ConfigurationKind.ALERT_CHANNEL) throw stale();
            items.add(item);
        }
        if (decision==null && !canSyncOwners(actor,base,items)) throw SafeFailure.forbidden();
        return items;
    }

    private ConfigurationSnapshot combine(ConfigurationSnapshot base,List<ConfigurationItem<?>> items) {
        var all = new HashMap<>(base.items());
        for (var item : items) all.put(item.id(),item);
        return authority.verified(base,all);
    }

    private List<Candidate> refresh(ConfigurationSnapshot base,List<ConfigurationItem<?>> items) {
        return describeGroup(combine(base,items),items);
    }

    private static List<Candidate> describeGroup(ConfigurationSnapshot next,List<ConfigurationItem<?>> items) {
        return items.stream().map(item -> describe(item,CandidateGraph.dependencies(next,item))).toList();
    }

    private ConfigurationItem<?> checked(ManagementActor actor, ConfigurationType<?> type, Candidate expected,
                                          ConfigurationSnapshot base) {
        var item = reader.latest(actor.environment(), type, expected.code()).orElseThrow(SafeFailure::missing);
        var items = new HashMap<>(base.items());
        items.put(item.id(), item);
        var next = authority.verified(base, items);
        if (!describe(item, CandidateGraph.dependencies(next, item)).equals(expected)) throw stale();
        return item;
    }

    static Candidate describe(ConfigurationItem<?> item, List<UUID> dependencies) {
        return new Candidate(item.id(), item.version(), item.revision(), item.code(), item.type().menu(),
                item.digest(), dependencies);
    }

    private RevisionStore.Head lock(ManagementActor actor, ConfigurationType<?> type, String code, long revision) {
        var head = revisions.lock(actor.environment(), type.kind(), code).orElseThrow(SafeFailure::missing);
        if (head.state() == RevisionStore.ObjectState.RETIRED) throw SafeFailure.missing();
        RowRevision.require(head.revision(), revision);
        return head;
    }

    private void owner(ManagementActor actor, UUID version) {
        if (!db.sql("SELECT EXISTS (SELECT 1 FROM config_version WHERE version_id=:version AND created_by=:actor)")
                .param("version", version).param("actor", actor.userId()).query(Boolean.class).single()) {
            throw SafeFailure.forbidden();
        }
    }

    private static void requireSame(RevisionStore.Head head, Candidate expected, VersionState state) {
        if (!head.version().equals(expected.version()) || !head.object().equals(expected.object())
                || head.stage() != state || !head.digest().equals(expected.digest())) throw stale();
    }

    private void move(ManagementActor actor, UUID version, VersionState from, VersionState to) {
        if (!revisions.move(version, List.of(from), to, actor.userId())) throw stale();
    }

    private static SafeFailure stale() {
        return SafeFailure.conflict("CONFIG.CANDIDATE_CHANGED", "최신 후보와 참조 설정을 다시 확인하세요.");
    }
}
