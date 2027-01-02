package io.utililabs.jag.oauth.internal.scope;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.*;
import io.utililabs.jag.shared.*;
import java.util.*;

/** Scope 변경은 조회와 저장 시점에 서버·거래별 조회 권한을 다시 검사한다. */
public final class ScopeManagement {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final AdministrationAudit audit;
    private final ScopeQuery query;

    /** 관리 노드에서만 설정 저장기와 변경 감사를 조립한다. */
    public ScopeManagement(ManagementGuard guard,ConfigurationAuthority authority,AdministrationAudit audit,ScopeQuery query) {
        this.guard=guard;
        this.authority=authority;
        this.audit=audit;
        this.query=query;
    }

    /** 인증 서버와 거래 선택에 사용하는 업무 ID와 이름이다. */
    public record Option(String code,String name) {}
    /** 활성 서버와 해당 사용자에게 허용된 신규 등록 여부다. */
    public record Options(List<Option> servers,boolean create) {}
    /** 서버 식별자는 사용자가 전달한 값 대신 운영 설정에서 찾는다. */
    public record Input(String server,String scope,String name,String description,boolean enabled,List<String> trades) {}
    /** 설정 상세에서 독립적으로 판정하는 편집·상태·삭제 권한이다. */
    public record Detail(Input document,long revision,boolean edit,boolean status,boolean remove,
                         ConfigurationAuthority.Impact impact,List<Option> available) {}

    /** 현재 사용자가 조회할 수 있는 활성 인증 서버만 반환한다. */
    public Options options() {
        return guard.readScoped("scopes:view",actor->{
            var access=actor.scope("auth-policies:view");
            var servers=authority.operating(actor).all(OAuthPolicyDocument.SERVER).stream()
                    .filter(s->s.document().enabled() && access.allows(s.id()))
                    .<Option>map(s->new Option(s.code(),s.document().name())).toList();
            return new Options(servers,ObjectActions.of(actor,"scopes").create());
        });
    }

    private ConfigurationItem<@NonNull ScopeDocument> read(ManagementActor actor,UUID objectId) {
        actor.requireObject("scopes:view",objectId);
        var item=authority.latest(actor,ScopeDocument.TYPE,query.code(actor,objectId));
        if (!item.id().equals(objectId)) throw SafeFailure.conflict();
        return item;
    }

    /** 다른 인증 서버의 동일 코드가 대신 열리지 않도록 상세는 항상 불변 객체로 조회한다. */
    public Detail detail(UUID objectId) {
        return guard.readScoped("scopes:view",actor->{
            var item=read(actor,objectId);
            var doc=item.document();
            var base=authority.operating(actor);
            references(actor,base,doc);
            var trades=new ArrayList<Option>();
            boolean used=false;
            for (var ref:base.items().values()) {
                if (ref.document().links().stream().noneMatch(link->link.kind()==ConfigurationKind.SCOPE
                        && link.code().equals(item.code()))) continue;
                used=true;
                if (ref.type().kind()==ConfigurationKind.TRADE && ref.document().enabled()
                        && actor.scope("apis:view").allows(ref.id())) trades.add(new Option(ref.code(),ref.document().name()));
            }
            trades.sort(Comparator.comparing(t->t.code()));
            var current=base.items().get(item.id());
            var input=new Input(doc.server(),doc.scope(),doc.name(),doc.description(),doc.enabled(),doc.trades());
            return new Detail(input,item.revision(),actor.scope("scopes:edit").allows(item.id()),
                    !used && actor.scope("scopes:status").allows(item.id()),
                    !used && !doc.enabled() && (current==null || !current.document().enabled())
                            && actor.scope("scopes:delete").allows(item.id()),authority.impact(actor,item,null),List.copyOf(trades));
        });
    }

    private static void references(ManagementActor actor,ConfigurationSnapshot base,ScopeDocument doc) {
        for (var link:doc.links()) {
            var target=base.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
            actor.requireObject(target.type().menu()+":view",target.id());
        }
    }

    private ConfigurationChange<@NonNull ScopeDocument> change(ManagementActor actor,UUID objectId,Long revision,Input input) {
        if (input==null || (objectId==null)!=(revision==null)) throw SafeFailure.conflict();
        actor.requireObject("scopes:edit",objectId);
        var base=authority.operating(actor);
        ConfigurationCode.require(input.server());
        var server=base.find(OAuthPolicyDocument.SERVER,input.server()).filter(i->i.document().enabled())
                .orElseThrow(SafeFailure::missing);
        actor.requireObject("auth-policies:view",server.id());
        var doc=new ScopeDocument(server.id(),server.code(),input.scope(),input.name(),input.description(),
                input.enabled(),input.trades());
        var code=ScopeReference.key(server.id(),doc.scope());
        if (objectId!=null && revision!=null) {
            var before=read(actor,objectId);
            RowRevision.require(before.revision(),revision);
            if (!before.code().equals(code)) throw SafeFailure.conflict();
            if (before.document().enabled()!=doc.enabled()) actor.requireObject("scopes:status",objectId);
            references(actor,base,before.document());
        }
        references(actor,base,doc);
        return new ConfigurationChange<>(ScopeDocument.TYPE,code,revision,doc,null);
    }

    /** 저장 전에 운영 세대와 설정 내용을 함께 확인한다. */
    public ConfigurationAuthority.Validation validate(UUID objectId,Long revision,Input input) {
        return guard.readScoped("scopes:edit",actor->authority.validate(actor,change(actor,objectId,revision,input)));
    }

    /** 변경 권한과 검증 근거가 유지되는 경우에만 저장하고 감사와 적용 접수를 같은 트랜잭션에 둔다. */
    public ConfigurationAuthority.Receipt save(UUID objectId,Long revision,Input input,
                                               ConfigurationAuthority.Validation validation,String reason) {
        return guard.changeObject("scopes:edit",actor->{
            var update=change(actor,objectId,revision,input);
            var text=reason(reason);
            authority.requireValidated(actor,update,validation);
            var result=authority.apply(actor,text,List.of(update));
            var saved=authority.latest(actor,ScopeDocument.TYPE,update.code());
            audit.record(actor,AuditEntry.of(AuditAction.SAVE,"scopes",saved.id(),input.scope())
                    .linked(result.approval(),null,result.deployment()).reason(text).change("revision",revision,saved.revision())
                    .summary("Scope 저장"));
            return result;
        });
    }

    /** 사용 중지와 참조 해제가 확인된 경우에만 공통 논리 폐기 절차를 적용한다. */
    public ConfigurationAuthority.Receipt remove(UUID objectId,long revision,long generation,String reason) {
        return guard.changeObject("scopes:delete",actor->{
            actor.requireObject("scopes:delete",objectId);
            var item=read(actor,objectId);
            RowRevision.require(item.revision(),revision);
            authority.impact(actor,item,generation);
            references(actor,authority.operating(actor),item.document());
            if (item.document().enabled()) throw SafeFailure.conflict();
            var text=reason(reason);
            var result=authority.apply(actor,text,List.of(ConfigurationChange.retire(ScopeDocument.TYPE,item.code(),revision)));
            audit.record(actor,AuditEntry.of(AuditAction.DELETE,"scopes",item.id(),item.document().scope())
                    .linked(result.approval(),null,result.deployment()).reason(text).summary("Scope 삭제"));
            return result;
        });
    }

    private static String reason(String reason) {
        var fields=InputDocument.of(Map.of("reason",Objects.toString(reason,"")));
        var text=fields.text("reason",500);
        fields.finish();
        return text;
    }
}
