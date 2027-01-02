package io.utililabs.jag.oauth.internal.client;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.oauth.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.*;

/** Client 기본 설정의 편집 경계다. 기존 Client의 긴급 차단, 발급 비밀과 거래별 권한은 변경하지 않는다. */
public final class ClientManagement {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final AdministrationAudit audit;
    private final ClientImportRule rules;

    /** 관리 노드에 한해 공통 저장기와 감사 기록을 같은 트랜잭션에 연결한다. */
    public ClientManagement(ManagementGuard guard,ConfigurationAuthority authority,AdministrationAudit audit,
                            ClientImportRule rules) {
        this.guard=guard;
        this.authority=authority;
        this.audit=audit;
        this.rules=rules;
    }

    /** 편집자가 조회 가능한 서버의 조합 선택지다. 발급용 개인 키를 반환하지 않는다. */
    public record Issuer(UUID id,String code,String name,List<Grant> grants,String policy,List<String> scopes) {}
    /** 선택 가능한 토큰 정책의 용도만 제공한다. */
    public record Policy(String code,String name,List<String> audiences,boolean refresh) {}
    /** 객체별 조회 범위를 거친 원천이다. */
    public record Options(boolean create,List<Issuer> issuers,List<Policy> policies,List<String> certificates,List<String> providers) {}
    /** 활성 상태와 긴급 차단은 서로 다른 속성이다. */
    public record Detail(ClientDocument document,long revision,boolean edit,boolean status) {}

    /** 하나의 운영 세대에서 발급 서버·Scope 쌍을 구성한다. 서버가 달라지면 같은 ID도 별개다. */
    public Options options() {
        return guard.readScoped("clients:view",actor->{
            var base=authority.operating(actor);
            var policies=actor.scope("auth-policies:view");
            var certs=actor.scope("keys-certificates:view");
            var scopes=new HashMap<UUID,List<String>>();
            ScopeReference.available(base,actor).forEach(ref->
                    scopes.computeIfAbsent(ref.serverId(),_->new ArrayList<>()).add(ref.scope()));
            var servers=new ArrayList<Issuer>();
            for (var item:base.all(SERVER)) {
                if (!item.document().enabled() || !policies.allows(item.id())) continue;
                var server=item.document().server();
                if (base.find(TOKEN,server.defaultPolicy()).filter(t->policies.allows(t.id())).isEmpty()) continue;
                servers.add(new Issuer(item.id(),item.code(),item.document().name(),server.grants(),
                        server.defaultPolicy(),scopes.getOrDefault(item.id(),List.of()).stream().sorted().toList()));
            }
            var tokens=base.all(TOKEN).stream().filter(t->t.document().enabled() && policies.allows(t.id()))
                    .<Policy>map(t->new Policy(t.code(),t.document().name(),t.document().access().audiences(),
                            t.document().access().refresh()!=null)).toList();
            var certificates=base.all(CertificateDocument.TYPE).stream().filter(t->certs.allows(t.id())
                    && t.document().enabled() && t.document().issuer()!=null).map(t->t.code()).toList();
            var providers=base.items().values().stream().filter(t->t.type().kind()==ConfigurationKind.BUSINESS_IDP
                    && policies.allows(t.id()) && t.document().enabled()).map(t->t.code()).sorted().toList();
            return new Options(ObjectActions.of(actor,"clients").create(),List.copyOf(servers),tokens,certificates,providers);
        });
    }

    private static void references(ManagementActor actor,ConfigurationSnapshot base,ClientDocument doc) {
        if (doc.registration()==null) throw SafeFailure.missing();
        for (var link:doc.links()) {
            var ref=base.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
            if (!ref.document().selectable(ConfigurationKind.CLIENT,link))
                actor.requireObject(ref.type().menu()+":view",ref.id());
        }
    }

    /** 인증서 전용 호출자를 OAuth Client로 열거나 덮어쓰지 않는다. */
    public Detail detail(String code) {
        ConfigurationCode.require(code);
        return guard.readScoped("clients:view",actor->{
            var item=authority.latest(actor,ClientDocument.TYPE,code);
            references(actor,authority.operating(actor),item.document());
            return new Detail(item.document(),item.revision(),actor.scope("clients:edit").allows(item.id()),
                    actor.scope("clients:status").allows(item.id()));
        });
    }

    private ConfigurationChange<@NonNull ClientDocument> change(ManagementActor actor,String code,Long revision,ClientDocument doc) {
        ConfigurationCode.require(code);
        if (doc==null) throw SafeFailure.invalid("document","Client 설정을 입력하세요.");
        var before=revision==null?null:authority.latest(actor,ClientDocument.TYPE,code);
        actor.requireObject("clients:edit",before==null?null:before.id());
        var base=authority.operating(actor);
        if (before!=null && revision!=null) {
            RowRevision.require(before.revision(),revision);
            references(actor,base,before.document());
        } else actor.requireObject("clients:view",null);
        rules.check(actor,code,doc,before);
        references(actor,base,doc);
        return new ConfigurationChange<>(ClientDocument.TYPE,code,revision,doc,null);
    }

    /** 변경할 내용과 검증한 운영 세대만 고정하며 저장하지 않는다. */
    public ConfigurationAuthority.Validation validate(String code,Long revision,ClientDocument doc) {
        return guard.readScoped("clients:edit",actor->authority.validate(actor,change(actor,code,revision,doc)));
    }

    /** 검증한 내용과 조회·상태 권한을 다시 확인한 후에만 저장하고 감사한다. */
    public ConfigurationAuthority.Receipt save(String code,Long revision,ClientDocument doc,
                                               ConfigurationAuthority.Validation validation,String reason) {
        return guard.changeObject("clients:edit",actor->{
            var update=change(actor,code,revision,doc);
            var fields=InputDocument.of(Map.of("reason",Objects.toString(reason,"")));
            var text=fields.text("reason",500);
            fields.finish();
            authority.requireValidated(actor,update,validation);
            var result=authority.apply(actor,text,List.of(update));
            var saved=authority.latest(actor,ClientDocument.TYPE,code);
            audit.record(actor,AuditEntry.of(AuditAction.SAVE,"clients",saved.id(),code)
                    .linked(result.approval(),null,result.deployment()).reason(text).change("revision",revision,saved.revision())
                    .summary("Client 기본 설정 저장"));
            return result;
        });
    }
}
