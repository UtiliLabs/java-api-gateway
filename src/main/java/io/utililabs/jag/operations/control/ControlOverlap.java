package io.utililabs.jag.operations.control;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.apicatalog.TradeDocument.ChannelRef;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.operations.control.ControlTargets.Kind;
import io.utililabs.jag.operations.control.ControlTargets.Reference;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** DB 중첩 비교 전용이다. 조회 권한 밖의 경로도 포함하므로 화면 응답과 실제 통제 대상에는 쓰지 않는다. */
final class ControlOverlap {
    private ControlOverlap() {}

    /** 같은 요청이 지나는 경로까지만 비교한다. 채널을 공유하는 다른 거래나 대체 서버까지 확장하지 않는다. */
    static List<Reference> candidates(ConfigurationSnapshot base,ControlTargets selection) {
        if (selection.kind()==Kind.ALL) return List.of();
        var result=new LinkedHashSet<>(selection.targets());
        if (selection.kind()==Kind.API) {
            for (var ref:selection.targets()) {
                var trade=base.find(TradeDocument.TYPE,ref.object()).orElseThrow().document();
                for (var source:trade.sources()) addChannel(base,source,result);
                addChannel(base,trade.target(),result);
            }
        } else {
            includeRoutes(base,selection,result);
        }
        return List.copyOf(result);
    }

    private static void includeRoutes(ConfigurationSnapshot base,ControlTargets selection,Set<Reference> result) {
        var selected=new HashSet<ChannelRef>();
        for (var ref:selection.targets()) {
            var adapter=base.find(AdapterDocument.TYPE,ref.object()).orElseThrow();
            selected.add(new ChannelRef(adapter.code(),ref.channel()));
        }
        for (var item:base.all(TradeDocument.TYPE)) {
            var trade=item.document();
            if (!trade.enabled()) continue;
            if (selection.kind()==Kind.SRC) {
                if (trade.sources().stream().noneMatch(selected::contains)) continue;
                addChannel(base,trade.target(),result);
            } else {
                if (!selected.contains(trade.target())) continue;
                for (var source:trade.sources()) addChannel(base,source,result);
            }
            result.add(new Reference(item.id(),null,null));
        }
    }

    private static void addChannel(ConfigurationSnapshot base,ChannelRef channel,Set<Reference> result) {
        base.find(AdapterDocument.TYPE,channel.adapter()).filter(item->item.document().enabled())
                .ifPresent(item->result.add(new Reference(item.id(),channel.channel(),null)));
    }
}
