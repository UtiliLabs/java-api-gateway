package io.utililabs.jag.operations.control;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.operations.control.ControlTargets.Kind;
import io.utililabs.jag.operations.control.ControlTargets.Reference;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.SafeFailure;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** 관리 요청 하나의 운영 세대와 권한으로만 통제 범위를 해석한다. 주소·인증 설정은 응답에 포함하지 않는다. */
final class ControlTargetCatalog {
    private final ConfigurationSnapshot base;
    private final ObjectAccess adapters;
    private final ObjectAccess trades;

    ControlTargetCatalog(ConfigurationSnapshot base,ManagementActor actor) {
        this.base=base;
        adapters=actor.scope("adapters:view");
        trades=actor.scope("apis:view");
    }

    /** 승인 후 같은 코드가 다시 등록되거나 통신 설정이 바뀌면 이전 대상으로 실행하지 않는다. */
    record Bound(Reference reference,UUID version,String code,String name) {}

    /** 권한 범위 내 거래만 반환한다. 특정 연결 서버는 해당 송신 설정을 사용할 수 있는 거래가 영향 후보이다. */
    record Impact(long generation,List<Bound> targets,List<String> trades) {}

    /** 행위 권한은 호출자가 확인한다. 하나라도 조회할 수 없으면 묶음 전체를 거절한다. */
    Impact inspect(ControlTargets selection,ObjectAccess action) {
        var kind=selection.kind();
        if (kind==Kind.ALL && !action.allows(null)) throw SafeFailure.forbidden();
        var targets=new ArrayList<Bound>();
        for (var ref:selection.targets()) {
            if (!action.allows(ref.object())) throw SafeFailure.forbidden();
            targets.add(kind==Kind.API ? trade(ref) : channel(kind,ref));
        }
        return new Impact(base.generation(),List.copyOf(targets),affected(kind,targets));
    }

    /** 통제 서버 주소를 노출하지 않고 활성 설정의 식별 정보만 반환한다. */
    record Choice(Kind kind,Reference reference,String code,String name) {}

    /** 화면에 표시할 수 있는 개수보다 하나 더 읽어 검색 범위를 좁힐 시점을 알린다. */
    List<Choice> choices(Kind kind,ObjectAccess edit,String search,int limit) {
        var result=new ArrayList<Choice>();
        if (kind==Kind.ALL) return List.of();
        if (kind==Kind.API) {
            for (var item:base.all(TradeDocument.TYPE)) {
                if (!item.document().enabled() || !trades.allows(item.id()) || !edit.allows(item.id())) continue;
                var choice=new Choice(kind,new Reference(item.id(),null,null),item.code(),item.document().name());
                if (add(result,choice,search,limit)) break;
            }
        } else {
            for (var item:base.all(AdapterDocument.TYPE)) {
                if (!item.document().enabled() || !adapters.allows(item.id()) || !edit.allows(item.id())) continue;
                for (var channel:item.document().channels()) {
                    if (!channel.enabled()) continue;
                    if (kind==Kind.ENDPOINT && channel instanceof HttpClientChannel client) {
                        for (var endpoint:client.endpoints()) {
                            if (!endpoint.enabled()) continue;
                            var ref=new Reference(item.id(),channel.key(),endpoint.id());
                            if (add(result,new Choice(kind,ref,item.code(),channel.name()),search,limit)) return result;
                        }
                    } else {
                        var ref=new Reference(item.id(),channel.key(),null);
                        if (matches(kind,ref,channel) &&
                                add(result,new Choice(kind,ref,item.code(),channel.name()),search,limit)) return result;
                    }
                }
            }
        }
        return result;
    }

    private static boolean add(List<Choice> found,Choice choice,String search,int limit) {
        var ref=choice.reference();
        var text=choice.code()+" "+choice.name()+" "+java.util.Objects.toString(ref.channel(),"")+" "+
                java.util.Objects.toString(ref.endpoint(),"");
        if (search.isEmpty() || text.toLowerCase(java.util.Locale.ROOT).contains(search)) found.add(choice);
        return found.size()>=limit;
    }

    private Bound trade(Reference ref) {
        if (!trades.allows(ref.object())) throw SafeFailure.forbidden();
        var item=base.find(TradeDocument.TYPE,ref.object()).filter(t->t.document().enabled())
                .orElseThrow(SafeFailure::missing);
        return new Bound(ref,item.version(),item.code(),item.document().name());
    }

    private Bound channel(Kind kind,Reference ref) {
        if (!adapters.allows(ref.object())) throw SafeFailure.forbidden();
        var item=base.find(AdapterDocument.TYPE,ref.object()).filter(t->t.document().enabled())
                .orElseThrow(SafeFailure::missing);
        var selected=item.document().channels().stream()
                .filter(ch->ch.enabled() && ch.key().equals(ref.channel()) && matches(kind,ref,ch))
                .findFirst().orElseThrow(SafeFailure::missing);
        return new Bound(ref,item.version(),item.code(),selected.name());
    }

    private static boolean matches(Kind kind,Reference ref,AdapterDocument.Channel channel) {
        if (kind==Kind.SRC) return channel instanceof HttpServerChannel;
        if (!(channel instanceof HttpClientChannel client)) return false;
        if (kind==Kind.TGT) return true;
        return kind==Kind.ENDPOINT && client.endpoints().stream()
                .anyMatch(endpoint->endpoint.enabled() && endpoint.id().equals(ref.endpoint()));
    }

    private List<String> affected(Kind kind,List<Bound> targets) {
        if (kind==Kind.API) return targets.stream().map(target->target.code()).sorted().toList();
        Set<TradeDocument.ChannelRef> channels=new HashSet<>();
        for (var target:targets) channels.add(new TradeDocument.ChannelRef(target.code(),target.reference().channel()));
        var result=new ArrayList<String>();
        for (var item:base.all(TradeDocument.TYPE)) {
            var trade=item.document();
            if (!trade.enabled() || !trades.allows(item.id())) continue;
            if (kind==Kind.ALL || channels.contains(trade.target()) || trade.sources().stream().anyMatch(channels::contains))
                result.add(item.code());
        }
        // 관리 노드가 달라도 동일한 변경의 확인값이 일치하도록 운영 스냅샷의 순회 순서를 제거한다.
        result.sort(java.util.Comparator.naturalOrder());
        return List.copyOf(result);
    }
}
