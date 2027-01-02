package io.utililabs.jag.configuration;

import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.VersionState;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.shared.FieldFailure;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** 파일 입력의 설정별 권한·변경 번호·형식과 묶음 전체 참조를 같은 경계에서 확인한다. */
public final class ConfigurationBatch {
    /** 한 트랜잭션에서 잠그는 설정 객체의 절대 상한이다. 파일의 데이터 행 수와 구별한다. */
    public static final int MAX_OBJECTS = 100;
    private final org.springframework.jdbc.core.simple.JdbcClient db;
    private final ConfigurationAuthority authority;
    private final ReleaseStore releases;
    private final ReleaseReader reader;
    private final RevisionStore revisions;
    private final DocumentCodec codec;
    private final Map<ConfigurationKind,ConfigurationImportRule<?>> rules;

    ConfigurationBatch(org.springframework.jdbc.core.simple.JdbcClient db, ConfigurationAuthority authority, ReleaseStore releases, ReleaseReader reader, RevisionStore revisions,
                       DocumentCodec codec,List<ConfigurationImportRule<?>> validators) {
        this.db = db;
        this.authority = authority;
        this.releases = releases;
        this.reader = reader;
        this.revisions = revisions;
        this.codec = codec;
        var registry = new HashMap<ConfigurationKind,ConfigurationImportRule<?>>();
        for (var validator : validators) {
            if (registry.put(validator.type().kind(),validator)!=null) throw new IllegalStateException("중복 설정 입력 규칙");
        }
        rules = Map.copyOf(registry);
    }

    /** 파일에서 읽은 JSON은 해당 업무의 등록 문서로만 변환한다. */
    public record Input(ConfigurationKind kind,String code,int schema,String json,boolean requireNew,boolean workbook) {
        /** 이관 문서는 참조 대상의 조회 권한까지 확인한다. */
        public Input(ConfigurationKind kind,String code,int schema,String json,boolean requireNew) {
            this(kind,code,schema,json,requireNew,false);
        }
        /** 기존 ID를 유지하는 파일 입력은 원래 메뉴의 변경 정책을 적용한다. */
        public Input(ConfigurationKind kind,String code,int schema,String json) {
            this(kind,code,schema,json,false);
        }
        @Override public String toString() {return kind.name();}
    }

    /** 대상 환경의 최신 번호·입력 요약값과 대상별 실효 결재 조건이다. 정책 변경 시 재검증한다. 새 등록이면 revision은 null이다. */
    public record Check(ConfigurationKind kind,String code,Long revision,String digest,boolean approval,boolean changed,
                        boolean decisionRequired,boolean instantAllowed) {}

    /** 화면 비교용 자료다. 후보와 운영이 다르면 둘을 같은 값으로 표시하지 않는다. */
    public record Comparison(Check check,ConfigurationDocument active,ConfigurationDocument latest,
                             ConfigurationDocument incoming) {}

    /** 검증 중에는 저장하거나 송신하지 않는다. */
    public record Preview(long generation,List<Comparison> items,boolean canApprove) {}

    private record Prepared(Preview preview,List<ConfigurationChange<?>> changes) {}

    /** 권한은 호출자 가드와 여기의 행별 범위를 모두 통과해야 한다. */
    public Preview preview(ManagementActor actor,List<Input> inputs) {
        return prepare(actor,inputs,releases.active(actor.environment()),Origin.FILE).preview();
    }

    /** 편집 양식 한 건의 참조 권한을 같은 운영 세대에서 확인한다. 미적용 참조는 권한 확인 전까지 내보내지 않는다. */
    public java.util.function.BiConsumer<ConfigurationKind,ConfigurationDocument> referenceGuard(ManagementActor actor) {
        var base = authority.base(releases.active(actor.environment()));
        return (source,document) -> requireReferences(actor,base,source,document,true);
    }

    // 기존 문서에서 참조를 삭제해도 조회 범위 밖의 대상을 조작하거나 비교 결과로 알아낼 수 없어야 한다.
    private static void requireReferences(ManagementActor actor,ConfigurationSnapshot base,
            ConfigurationKind source,ConfigurationDocument document,boolean workbook) {
        for (var link:document.links()) {
            var ref=base.find(link.kind(),link.code()).orElseThrow(SafeFailure::forbidden);
            if (ReferenceAccess.assignment(document,link)) continue;
            if (!workbook || !ref.document().selectable(source,link))
                actor.requireObject(ref.type().menu()+":view",ref.id());
        }
        ReferenceAccess.requireAccess(actor,base,document);
    }

    /** 한 종류의 양식에서 변경할 설정별로 조회 가능한 영향 거래만 추린다. 세대가 달라지면 저장 전 재검증한다. */
    public Map<String,List<String>> impacts(ManagementActor actor,Preview preview) {
        var pointer = releases.active(actor.environment());
        if (pointer.generation()!=preview.generation()) throw SafeFailure.conflict();
        var base = authority.base(pointer);
        var scope = actor.scope("apis:view");
        if (!scope.present() || preview.items().stream().noneMatch(i->i.check().changed() && i.active()!=null))
            return Map.of();
        // 승인 필요 여부와 무관하게 같은 운영본을 기준으로 한 번만 역참조를 구성한다.
        var find = CandidateGraph.reverseIndex(base);
        var result = new HashMap<String,List<String>>();
        for (var comparison : preview.items()) {
            var check = comparison.check();
            if (!check.changed() || comparison.active()==null) continue;
            var root = base.find(check.kind(),check.code()).orElseThrow(SafeFailure::conflict);
            actor.requireObject(root.type().menu()+":view",root.id());
            var trades = find.apply(List.of(root.id())).stream().filter(t -> scope.allows(t.id()))
                    .map(element -> element.code()).sorted().toList();
            if (!trades.isEmpty()) result.put(check.code(),List.of("조회 가능한 영향 거래 "+trades.size()+"건 · "+
                    String.join(", ",trades.stream().limit(3).toList())+(trades.size()>3?" 외":"")));
        }
        return Map.copyOf(result);
    }

    /** 화면에서 검증한 운영 세대와 대상별 변경 번호·요약값이다. */
    public record Evidence(long generation,List<Check> checks) {}

    /** 권한 검사를 마친 파일의 전건 저장 결과다. 신청 묶음과 관리 메뉴의 적용 작업은 구분한다. */
    public record Result(List<Saved> saved,UUID approval,UUID deployment,boolean pendingApproval) {}

    /** 같은 코드가 여러 종류에 있어도 이관 후 조회 권한을 구별하는 최소 식별 정보다. */
    public record Saved(ConfigurationKind kind,String menu,String code,long revision) {}

    /** 설정 모듈에서 승인 모듈의 내부 구현에 의존하지 않고 묶음 신청을 위임한다. */
    public record Submitted(UUID approval,UUID deployment,boolean pendingApproval) {}

    /** 저장 트랜잭션에서 승인과 자동 동기화 작업을 함께 접수한다. */
    public interface Submission {
        /** 환경 잠금과 요청자 트랜잭션 안에서만 호출한다. */
        Submitted request(ManagementActor actor,List<CandidateAuthority.Candidate> candidates,String reason,boolean immediate);
    }

    /** 실제 저장 전 동일한 전체 검사를 다시 한다. 사용자가 확인하지 않은 대상은 새로 덮어쓰지 않는다. */
    public Result save(ManagementActor actor,List<Input> inputs,Evidence expected,boolean allowChange,String reason,
                       Submission submission,boolean immediate) {
        return save(actor,inputs,expected,allowChange,reason,submission,immediate,Origin.FILE);
    }

    // 입력 출처는 서버 진입점에서만 정한다. 파일의 필드로 가져오기 권한 검사를 생략할 수 없다.
    // 보호 값은 소유 모듈에서 검증한 화면 입력으로만 받는다. 파일 DTO에는 보호 값 필드가 없다.
    private record Origin(boolean form,Map<String,ConfigurationChange<?>> values) {
        static final Origin FILE=new Origin(false,Map.of());
        static Origin forms(List<ConfigurationChange<?>> changes) {
            var values=new HashMap<String,ConfigurationChange<?>>();
            for (var change:changes) {
                if (values.put(change.type().kind()+"/"+change.code(),change)!=null)
                    throw SafeFailure.invalid("code","동일한 설정을 중복 등록할 수 없습니다.");
            }
            return new Origin(true,Map.copyOf(values));
        }
        byte[] secret(Input input) {
            return form?values.get(input.kind()+"/"+input.code()).secret():null;
        }
    }

    private Input form(ConfigurationChange<?> change) {
        var type=change.type();
        if ((!type.approval() && !type.separateStatus()) || (change.secret()!=null && type.kind()!=ConfigurationKind.ALERT_CHANNEL)
                || !type.document().isInstance(change.document()))
            throw SafeFailure.forbidden();
        ConfigurationCode.require(change.code());
        return new Input(type.kind(),change.code(),type.schema(),codec.write(change.requiredDocument()),change.revision()==null);
    }

    /** 소유 화면에서 입력한 단건의 검증 정보다. 문서 원문은 반환하지 않는다. */
    public Evidence validateForm(ManagementActor actor,ConfigurationChange<?> change) {
        var check=inspectForm(actor,change);
        if (!check.checks().getFirst().changed()) throw SafeFailure.invalid("document","변경한 설정이 없습니다.");
        return check;
    }

    /** 송신 없는 샘플 시험은 변경이 없는 운영본도 동일한 범위·세대·입력 검증을 거쳐 허용한다. */
    public Evidence inspectForm(ManagementActor actor,ConfigurationChange<?> change) {
        return inspectForms(actor,List.of(change));
    }

    /** 한 화면에서 같이 편집한 상위 설정과 하위 설정을 같은 운영 세대에서 검증한다. */
    public Evidence inspectForms(ManagementActor actor,List<ConfigurationChange<?>> changes) {
        var rows=List.copyOf(changes);
        var prepared=prepare(actor,rows.stream().map(this::form).toList(),releases.active(actor.environment()),Origin.forms(rows));
        var checks=prepared.preview().items().stream().map(value->value.check()).toList();
        revisionsMatch(rows,checks);
        return new Evidence(prepared.preview().generation(),checks);
    }

    private static void revisionsMatch(List<ConfigurationChange<?>> rows,List<Check> checks) {
        if (checks==null || checks.size()!=rows.size()) throw SafeFailure.conflict();
        for (int i=0;i<rows.size();i++) {
            var row=rows.get(i);
            var check=checks.get(i);
            if (check==null || check.kind()!=row.type().kind() || !row.code().equals(check.code())
                    || !java.util.Objects.equals(row.revision(),check.revision())) throw SafeFailure.conflict();
        }
    }

    /** 화면에서 본 변경 번호와 검증 자료를 모두 비교하고 저장 트랜잭션에서 객체 권한을 다시 검사한다. */
    public Result saveForm(ManagementActor actor,ConfigurationChange<?> change,Evidence expected,String reason,
                           Submission submission,boolean immediate) {
        return saveForms(actor,List.of(change),expected,reason,submission,immediate);
    }

    /** 여러 대상의 결재가 다를 경우에도 실제 변경 전체를 하나의 단위로 신청한다. */
    public Result saveForms(ManagementActor actor,List<ConfigurationChange<?>> changes,Evidence expected,String reason,
                            Submission submission,boolean immediate) {
        if (reason==null || reason.isBlank() || reason.length()>500 || reason.codePoints().anyMatch(Character::isISOControl))
            throw SafeFailure.invalid("reason","변경 사유를 한 줄로 1~500자 입력하세요.");
        var rows=List.copyOf(changes);
        if (expected==null) throw SafeFailure.conflict();
        revisionsMatch(rows,expected.checks());
        return save(actor,rows.stream().map(this::form).toList(),expected,true,reason,submission,immediate,Origin.forms(rows));
    }

    private Result save(ManagementActor actor,List<Input> inputs,Evidence expected,boolean allowChange,String reason,
                        Submission submission,boolean immediate,Origin origin) {
        var pointer = releases.lock(actor.environment());
        var prepared = prepare(actor,inputs,pointer,origin);
        var checks = prepared.preview().items().stream().map(value -> value.check()).toList();
        if (!new Evidence(pointer.generation(),checks).equals(expected)) throw SafeFailure.conflict();
        if (prepared.changes().isEmpty()) throw SafeFailure.invalid("items","저장할 변경이 없습니다.");
        var base = authority.base(pointer);
        for (var change : prepared.changes()) {
            if (change.revision()==null) continue;
            if (!allowChange) throw SafeFailure.invalid("conflict","기존 설정을 새 변경으로 저장할지 확인하세요.");
            var head = revisions.lock(actor.environment(), change.type().kind(), change.code()).orElseThrow(SafeFailure::missing);
            if (head.revision()!=change.revision() || !head.version().equals(head.active())
                    && head.stage()!=VersionState.REJECTED && head.stage()!=VersionState.WITHDRAWN) {
                throw SafeFailure.conflict("CONFIG.BATCH_PENDING","대상에 미처리 후보가 있습니다. 기존 후보를 먼저 처리하세요.");
            }
        }
        boolean approval = checks.stream().anyMatch(check -> check.changed() && check.approval());
        if (immediate && (!approval || !prepared.preview().canApprove())) throw SafeFailure.forbidden();
        if (!approval) {
            var receipt = authority.apply(actor,reason,prepared.changes());
            var rows = new ArrayList<Saved>();
            // 적용 결과는 변경 입력과 동일 순서다. 같은 이름의 다른 종류를 코드만으로 연결하지 않는다.
            for (int i=0; i<receipt.items().size(); i++) {
                var saved = receipt.items().get(i);
                var type = prepared.changes().get(i).type();
                if (saved.changed()) rows.add(new Saved(type.kind(),type.menu(),saved.code(),saved.revision()));
            }
            return new Result(List.copyOf(rows),receipt.approval(),receipt.deployment(),false);
        }
        return submit(actor,base,prepared.changes(),submission,reason,immediate);
    }

    private Result submit(ManagementActor actor,ConfigurationSnapshot base,List<ConfigurationChange<?>> changes,
                          Submission submission,String reason,boolean immediate) {
        // 하나라도 승인 대상이면 관리 메뉴 변경도 단독으로 적용할 수 없도록 전건을 신청 상태에 둔다.
        var items = new HashMap<>(base.items());
        var saved = new ArrayList<ConfigurationItem<?>>();
        for (var change : changes) {
            var item = append(actor,change);
            items.put(item.id(),item);
            saved.add(item);
        }
        var candidate = authority.verified(base,items);
        var members = new ArrayList<CandidateAuthority.Candidate>();
        for (var item : saved) {
            authority.link(candidate,item);
            members.add(CandidateAuthority.describe(item,CandidateGraph.dependencies(candidate,item)));
        }
        var request = submission.request(actor,List.copyOf(members),reason,immediate);
        return new Result(saved.stream().<Saved>map(item ->
                new Saved(item.type().kind(),item.type().menu(),item.code(),item.revision())).toList(),request.approval(),request.deployment(),request.pendingApproval());
    }

    private <T extends ConfigurationDocument> ConfigurationItem<T> append(ManagementActor actor,ConfigurationChange<T> change) {
        var type = change.type();
        var object = change.revision()==null
                ? revisions.register(actor.environment(),type.kind(),change.code(),actor.userId()).orElseThrow(SafeFailure::conflict)
                : revisions.lock(actor.environment(),type.kind(),change.code()).orElseThrow(SafeFailure::missing).object();
        if (type.approval()) actor.requireObject(type.menu()+":request",object);
        return revisions.append(type,object,change.code(),change.revision()==null ? 1 : change.revision()+1,
                change.requiredDocument(),change.secret(),VersionState.SUBMITTED,actor.userId());
    }

    private Prepared prepare(ManagementActor actor,List<Input> inputs, ReleaseStore.Active pointer,Origin origin) {
        if (inputs.isEmpty() || inputs.size()>MAX_OBJECTS) throw SafeFailure.invalid("items","1~"+MAX_OBJECTS+"건을 선택하세요.");
        var base = authority.base(pointer);
        var items = new HashMap<>(base.items());
        var changes = new ArrayList<ConfigurationChange<?>>();
        var checks = new ArrayList<Comparison>();
        var seen = new HashSet<String>();
        boolean canApprove = true;
        boolean needsDecision = false;
        var policies = ActionApproval.menus(db);
        var rulesByScope=new ApprovalScopeRules(db,actor);
        var errors = new ArrayList<FieldFailure>();
        for (var input : inputs) {
            try {
                var rule = rules.get(input.kind());
                if (rule==null || !seen.add(input.kind()+"/"+input.code().toUpperCase(Locale.ROOT))) {
                    throw SafeFailure.invalid("kind","지원하지 않는 설정이거나 같은 ID가 두 번 포함됐습니다.");
                }
                var result = check(actor,input,rule,base,items,changes,policies,rulesByScope,origin);
                if (result.check().changed()) {
                    needsDecision |= result.check().decisionRequired();
                    canApprove &= result.check().instantAllowed();
                }
                checks.add(result);
            } catch (SafeFailure failure) {
                if (failure.kind()==SafeFailure.Kind.FORBIDDEN) throw failure;
                var path="items["+checks.size()+"]";
                if (failure.fields().isEmpty()) {
                    errors.add(new FieldFailure(path,input.code(),failure.getMessage()));
                } else {
                    // 단건 검증기의 안전한 필드별 안내를 공통 오류 제목으로 덮지 않는다.
                    for (var field:failure.fields()) {
                        errors.add(new FieldFailure(path+"."+field.path(),input.code(),field.message()));
                    }
                }
                checks.add(null);
            } catch (tools.jackson.core.JacksonException | IllegalArgumentException invalid) {
                errors.add(new FieldFailure("items["+checks.size()+"]",input.code(),"문서 형식이나 필수 입력이 올바르지 않습니다."));
                checks.add(null);
            }
        }
        if (!errors.isEmpty()) throw SafeFailure.invalid(errors);
        // 통신 키·Audience처럼 소유 메뉴에서 허용한 양식 참조만 단건 선택기와 같은 범위로 처리한다. 이관 파일에는 적용하지 않는다.
        boolean workbook = inputs.stream().allMatch(value -> value.workbook());
        for (var change : changes) {
            for (var link : change.requiredDocument().links()) {
                if (ReferenceAccess.assignment(change.requiredDocument(),link)) continue;
                var ref = base.find(link.kind(),link.code());
                if (ref.isPresent() && !(workbook && ref.get().document().selectable(change.type().kind(),link)))
                    actor.requireObject(ref.get().type().menu()+":view",ref.get().id());
            }
        }
        var verified=authority.verified(base,items);
        for (var change:changes) {
            var document=change.requiredDocument();
            ReferenceAccess.requireAccess(actor,verified,document);
            if (document instanceof ConfigurationTopology.Trade) {
                var object=change.revision()==null ? null : verified.find(change.type().kind(),change.code())
                        .orElseThrow(SafeFailure::conflict).id();
                ReferenceAccess.requireAssignments(actor,base,verified,object,document);
            }
        }
        return new Prepared(new Preview(pointer.generation(),List.copyOf(checks),needsDecision && canApprove),List.copyOf(changes));
    }

    // 비교 화면에 포함되는 운영본과 최신 후보를 모두 검사한다. 조회할 수 없는 기존 참조는 삭제도 불가하다.
    private void checkPrevious(ManagementActor actor,ConfigurationSnapshot base,Input input,boolean form,
                                      ConfigurationItem<?> active,ConfigurationItem<?> latest) {
        if (latest==null) return;
        if (input.kind()!=ConfigurationKind.CLIENT && input.kind()!=ConfigurationKind.CEL
                    && input.kind()!=ConfigurationKind.FORWARD && input.kind()!=ConfigurationKind.RESPONSE
                    && input.kind()!=ConfigurationKind.TRAFFIC && input.kind()!=ConfigurationKind.ASYNC
                    && input.kind()!=ConfigurationKind.LOG && input.kind()!=ConfigurationKind.ALERT_RULE
                    && input.kind()!=ConfigurationKind.ALERT_CHANNEL) {
            ReferenceAccess.requirePrevious(actor,base,latest);
            return;
        }
        if (form && input.kind()==ConfigurationKind.ALERT_CHANNEL) {
            // 반려된 첫 등록의 채널은 운영 구성에 없다. 소유 화면에서만 최신 참조의 권한과 종료 상태를 별도 확인한다.
            var missing=new java.util.HashSet<String>();
            for (var link:latest.document().links()) {
                if (link.kind()!=input.kind()) throw SafeFailure.forbidden();
                var target=base.find(link.kind(),link.code()).orElse(null);
                if (target==null) missing.add(link.code());
                else actor.requireObject(target.type().menu()+":view",target.id());
            }
            if (!missing.isEmpty() && authority.heads(actor,latest.type(),missing).values().stream().anyMatch(head->!head.dismissed()))
                throw SafeFailure.conflict("CONFIG.BATCH_PENDING","전달 채널의 변경을 먼저 처리하세요.");
        } else {
            requireReferences(actor,base,input.kind(),latest.document(),input.workbook());
        }
        if (active!=null && !active.version().equals(latest.version()))
            requireReferences(actor,base,input.kind(),active.document(),input.workbook());
    }

    private <T extends ConfigurationDocument> Comparison check(ManagementActor actor,Input input,
            ConfigurationImportRule<T> rule,ConfigurationSnapshot base,Map<UUID,ConfigurationItem<?>> items,
            List<ConfigurationChange<?>> changes,java.util.Set<String> policies,ApprovalScopeRules rulesByScope,Origin origin) {
        var type = rule.type();
        var latest = reader.latest(actor.environment(),type,input.code()).orElse(null);
        var object = latest==null ? null : latest.id();
        if (!origin.form()) actor.requireObject(type.menu()+":import",object);
        else actor.requireObject(type.menu()+":view",object);
        actor.requireObject(type.menu()+":edit",object);
        if (input.requireNew() && latest!=null) throw SafeFailure.invalid("code","신규 ID가 이미 사용 중입니다.");
        if (latest==null && revisions.exists(actor.environment(),type.kind(),input.code())) {
            throw SafeFailure.invalid("code","대소문자 충돌 또는 폐기된 ID입니다.");
        }
        var protectedValue=origin.secret(input);
        if (protectedValue==null && latest!=null && latest.secret()!=null) throw SafeFailure.forbidden();
        var active = base.find(type,input.code()).orElse(null);
        if (protectedValue==null && active!=null && active.secret()!=null) throw SafeFailure.forbidden();
        if (input.schema()!=type.schema()) throw SafeFailure.invalid("schema","지원하지 않는 설정 형식입니다.");
        var next = java.util.Objects.requireNonNull(codec.read(type,input.schema(),input.json()));
        checkPrevious(actor,base,input,origin.form(),active,latest);
        if (origin.form()) rule.checkForm(actor,input.code(),next,latest);
        else rule.check(actor,input.code(),next,latest);
        String digest = revisions.digest(type,next,protectedValue);
        boolean changed = active==null || !digest.equals(active.digest());
        Long revision = latest==null ? null : latest.revision();
        // 한 번 읽은 운영본과 대상 권한을 사용한다. 혼합 이관은 신청 대상 외의 변경도 같은 묶음으로 결정한다.
        var menu=type.menu();
        boolean governed=policies.contains(menu);
        // 편집과 상태 정책을 분리한 관리 설정은 결재 카탈로그가 누락되면 직접 적용하지 않는다.
        if (type.separateStatus() && !type.approval() && !governed) throw SafeFailure.forbidden();
        var policy=changed && governed ? rulesByScope.resolve(menu+":edit",object)
                : new ActionApproval(false,false);
        if (changed && governed && type.separateStatus() && active!=null && active.document().enabled()!=next.enabled()) {
            var json=tools.jackson.databind.json.JsonMapper.shared();
            var before=json.readTree(codec.write(active.document()));
            var after=json.readTree(codec.write(next));
            if (!(before instanceof tools.jackson.databind.node.ObjectNode original)
                    || !(after instanceof tools.jackson.databind.node.ObjectNode incoming)) throw SafeFailure.conflict();
            original.remove("enabled");
            incoming.remove("enabled");
            policy=ActionApproval.combine(policy,rulesByScope.resolve(menu+":status",object),
                    true,!original.equals(incoming) || !java.util.Arrays.equals(active.secret(),protectedValue));
        }
        boolean approval=type.approval() || policy.required();
        boolean instant=changed && actor.scope(menu+":view").allows(object)
                && (!governed || actor.scope(menu+":approve").allows(object) && (!policy.required() || policy.instant()));
        if (changed) {
            // 반려·회수된 최신본과 상태가 같아도 운영본을 켜거나 끄는 권한은 필요하다.
            if ((active!=null && next.requiresStatus(active.document()))
                    || (latest!=null && next.requiresStatus(latest.document()))) {
                actor.requireObject(menu+":status",object);
            }
            if (approval) actor.requireObject(type.menu()+":request",object);
            var id = object==null ? UUID.randomUUID() : object;
            items.put(id,new ConfigurationItem<>(id,UUID.randomUUID(),revision==null ? 1 : revision+1,type,input.code(),next,protectedValue,digest));
            changes.add(new ConfigurationChange<>(type,input.code(),revision,next,protectedValue));
        }
        return new Comparison(new Check(type.kind(),input.code(),revision,digest,approval,changed,policy.required(),instant),
                active==null ? null : active.document(),latest==null ? null : latest.document(),next);
    }
}
