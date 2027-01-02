package io.utililabs.jag.policy.communication.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.communication.CommunicationPlans;
import io.utililabs.jag.policy.communication.CommunicationPolicy;
import io.utililabs.jag.shared.*;
import java.util.*;

/** 조회 가능한 활성 참조의 이름만 제공한다. 임의의 주소나 원문을 사용하지 않는다. */
public final class CommunicationOptions {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;

    /** 후보 목록은 현재 승인 세대에서만 구성한다. */
    public CommunicationOptions(ManagementGuard guard,ConfigurationAuthority authority) {
        this.guard=guard;
        this.authority=authority;
    }

    /** 코드와 운영 화면에 표시할 이름이다. */
    public record Option(String code,String name) {}

    /** 요청 식별 항목 또는 송신 Adapter와 하위 채널을 선택한다. */
    public List<Option> search(String ref,String keyword,String adapter,String channel) {
        if (keyword.length()>144) throw SafeFailure.invalid("keyword","검색어를 줄여 주세요.");
        var term=keyword.strip().toLowerCase(Locale.ROOT);
        return guard.readScoped(CommunicationPolicy.Kind.ASYNC.type().menu()+":edit",actor->{
            var current=authority.operating(actor);
            if ("PROFILE".equals(ref)) {
                var row=current.find(ConfigurationKind.ADAPTER,adapter).orElseThrow(SafeFailure::missing);
                actor.requireObject(row.type().menu()+":view",row.id());
                if (!row.document().enabled()) return List.<Option>of();
                var key=new CommunicationPlans.Channel(row.id(),channel);
                return current.part(CommunicationPlans.Compiled.class).profiles().getOrDefault(key,Set.of()).stream()
                        .filter(code->code.toLowerCase(Locale.ROOT).contains(term)).sorted().limit(101)
                        .<Option>map(code->new Option(code,"")).toList();
            }
            if (ref.startsWith("CHANNEL:")) {
                var item=current.find(ConfigurationKind.ADAPTER,ref.substring("CHANNEL:".length())).orElseThrow(SafeFailure::missing);
                actor.requireObject(item.type().menu()+":view",item.id());
                if (!item.document().enabled()) return List.<Option>of();
                return ConfigurationTopology.adapter(item).channelStream().filter(c->c instanceof ConfigurationTopology.HttpSender && c.enabled())
                        .<Option>map(c->new Option(c.key(),c.name())).filter(o->matches(o,term)).limit(101).toList();
            }
            var kind=switch (ref) {
                case "ITEM" -> ConfigurationKind.VALUE_ITEM;
                case "ADAPTER" -> ConfigurationKind.ADAPTER;
                default -> throw SafeFailure.invalid("ref","참조 유형을 확인하세요.");
            };
            return current.items().values().stream().filter(item->item.type().kind()==kind && item.document().enabled()
                    && actor.scope(item.type().menu()+":view").allows(item.id()))
                    .filter(item->switch (item.document()) {
                        case ValueItemDocument v -> !v.secret() && "REQUEST".equals(v.direction()) && v.purposes().contains("TRACE_ID");
                        case ConfigurationTopology.Adapter a -> a.channelStream().anyMatch(c->c instanceof ConfigurationTopology.HttpSender && c.enabled());
                        default -> false;
                    }).<Option>map(item->new Option(item.code(),item.document().name())).filter(o->matches(o,term))
                    .sorted(Comparator.comparing(o->o.code())).limit(101).toList();
        });
    }

    private static boolean matches(Option option,String term) {
        return (option.code()+" "+option.name()).toLowerCase(Locale.ROOT).contains(term);
    }
}
