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
        return List.copyOf(result);
    }
}
