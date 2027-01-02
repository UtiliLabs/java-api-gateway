package io.utililabs.jag.oauth.internal.policy;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.keymaterial.SigningKeyCatalog;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import io.utililabs.jag.shared.*;
import java.util.*;
import java.util.stream.Collectors;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.*;

/** 단건과 복사는 같은 입력 검사를 사용한다. 권한·정책·대상 변경은 저장 직전에 재검증한다. */
public final class PolicyManagement {
    private final ConfigurationAuthority authority;
    private final ManagementGuard guard;
    private final AdministrationAudit audit;
    private final SigningKeyCatalog keys;

    /** 환경과 사용자 범위는 관리 가드에서만 얻는다. */
    public PolicyManagement(ConfigurationAuthority authority,ManagementGuard guard,AdministrationAudit audit,SigningKeyCatalog keys) {
        this.authority=authority;
        this.guard=guard;
        this.audit=audit;
        this.keys=keys;
    }

    /** 화면에 노출 가능한 참조만 포함한다. */
    public record Option(String code,String name,String format,String algorithm) {}
    /** 선택 목록은 저장 요청에 포함하지 않는다. */
    public record Choices(List<Option> policies,List<Option> keys,boolean create,PolicyDefaults defaults) {}
    /** 현재 편집 근거와 사용자가 열람할 수 있는 영향 거래다. */
    public record Detail(String code,long revision,OAuthPolicyDocument document,ConfigurationAuthority.Impact impact,
                         boolean edit,boolean status) {}

    /** 운영본에 존재하며 권한이 있는 키와 정책만 선택할 수 있다. */
    public Choices choices() {
        return guard.readScoped("auth-policies:view",actor->{
            var snapshot=authority.operating(actor);
            var policies=snapshot.all(TOKEN).stream().filter(p->p.document().enabled()
                    && actor.scope("auth-policies:view").allows(p.id())).<Option>map(p->{
                var access=p.document().access();
                return new Option(p.code(),p.document().name(),access.format().name(),Objects.toString(access.algorithm(),null));
            }).toList();
            var assets=snapshot.all(CertificateDocument.TYPE).stream().filter(k->k.document().enabled()
                    && actor.scope("keys-certificates:view").allows(k.id())).toList();
            var algorithms=keys.algorithms(assets.stream().map(element -> element.id()).collect(Collectors.toSet()));
            return new Choices(policies,assets.stream().filter(k->algorithms.containsKey(k.id())).<Option>map(k->
                    new Option(k.code(),k.document().name(),null,algorithms.get(k.id()))).toList(),
                    ObjectActions.of(actor,"auth-policies").create(),PolicyDefaults.read(snapshot.part(CodeBook.class)));
        });
    }

    /** 유형별 내부 ID를 유지한다. 이력이나 다른 서버에서 넘어온 이름만으로 유형을 결정하지 않는다. */
    public Detail detail(String kind,String code) {
        return guard.readScoped("auth-policies:view",actor->{
            var item=authority.latest(actor,resolve(kind),code);
            references(actor,item.document());
            return new Detail(code,item.revision(),item.document(),authority.impact(actor,item,null),
                    actor.scope("auth-policies:edit").allows(item.id()),actor.scope("auth-policies:status").allows(item.id()));
        });
    }

    private static ConfigurationType<@NonNull OAuthPolicyDocument> resolve(String kind) {
        return switch(kind) {
            case "AUTH_SERVER" -> SERVER;
            case "ACCESS_POLICY" -> TOKEN;
            default -> throw SafeFailure.missing();
        };
    }

    private void references(ManagementActor actor,OAuthPolicyDocument document) {
        if (document.server()==null) return;
        var base=authority.operating(actor);
        for (var link:document.links()) {
            var target=base.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
            actor.requireObject(target.type().menu()+":view",target.id());
        }
    }

    private ConfigurationChange<@NonNull OAuthPolicyDocument> prepare(ManagementActor actor,String kind,String code,
            Long revision,OAuthPolicyDocument document) {
        var type=resolve(kind);
        if (document==null) throw SafeFailure.invalid("document","정책 내용을 입력하세요.");
        var before=revision==null?null:authority.latest(actor,type,code);
        actor.requireObject("auth-policies:edit",before==null?null:before.id());
        if (before!=null) {
            if (revision==null) throw SafeFailure.conflict();
            RowRevision.require(before.revision(),revision);
            references(actor,before.document());
            if (before.document().enabled()!=document.enabled()) actor.requireObject("auth-policies:status",before.id());
        }
        ConfigurationCode.require(code);
        if (type!=document.policyType()) throw SafeFailure.invalid("type","정책 유형이 다릅니다.");
        references(actor,document);
        return new ConfigurationChange<>(type,code,revision,document,null);
    }

    /** 저장하지 않고 공통 엔진으로 구성·의존 관계를 검증한다. */
    public ConfigurationAuthority.Validation validate(String kind,String code,Long revision,OAuthPolicyDocument document) {
        return guard.readScoped("auth-policies:edit",actor->authority.validate(actor,prepare(actor,kind,code,revision,document)));
    }

    /** 검증한 설정만 한 트랜잭션으로 저장·적용 요청·감사한다. */
    public ConfigurationAuthority.Receipt save(String kind,String code,Long revision,OAuthPolicyDocument document,
                                               ConfigurationAuthority.Validation confirmation,String reason) {
        return guard.changeObject("auth-policies:edit",actor->{
            var change=prepare(actor,kind,code,revision,document);
            var fields=InputDocument.of(Map.of("reason",Objects.toString(reason,"")));
            var text=fields.text("reason",500);
            fields.finish();
            authority.requireValidated(actor,change,confirmation);
            var result=authority.apply(actor,text,List.of(change));
            var item=authority.latest(actor,change.type(),code);
            audit.record(actor,AuditEntry.of(AuditAction.SAVE,"auth-policies",item.id(),code)
                    .linked(result.approval(),null,result.deployment()).reason(text).change("revision",revision,item.revision())
                    .summary("인증 정책 저장"));
            return result;
        });
    }
}
