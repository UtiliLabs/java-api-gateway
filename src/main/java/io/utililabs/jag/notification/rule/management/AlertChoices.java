package io.utililabs.jag.notification.rule.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.notification.channel.AlertDestination;
import io.utililabs.jag.notification.rule.AlertEvent;
import io.utililabs.jag.notification.rule.AlertRule;
import io.utililabs.jag.shared.*;
import java.util.*;
import java.util.stream.Stream;

/** 등록 선택지는 현재 환경의 사용 중인 운영본과 조회 권한의 교집합이다. */
public final class AlertChoices {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;

    /** 승인되지 않은 후보를 참조하지 않는다. */
    public AlertChoices(ManagementGuard guard,ConfigurationAuthority authority) {
        this.guard=guard;
        this.authority=authority;
    }

    /** 단위와 유효한 감시 대상은 서버 검증 규칙으로부터 구한다. */
    public record Event(AlertEvent event,AlertEvent.Unit unit,boolean window,boolean lower,List<AlertRule.@org.jspecify.annotations.NonNull Scope> scopes) {}
    /** 선택창에는 보호된 값이 필요하지 않다. */
    public record Option(String code,String name) {}
    /** 수신 그룹과 감시 대상은 서로 다른 참조다. */
    public enum Source { GROUP, API, CHANNEL, HEALTH }

    /** 공통 코드에서 사용 중지된 사건은 등록할 수 없다. */
    public List<Event> events() {
        return guard.readScoped(AlertRule.TYPE.menu()+":view",actor->{
            var active=authority.operating(actor).part(CodeBook.class).codes("ALERT_EVENT");
            return Arrays.stream(AlertEvent.values()).filter(event->active.contains(event.name()))
                    .<Event>map(event->new Event(event,event.unit(),event.window(),event.lower(),
                            Arrays.stream(AlertRule.Scope.values()).filter(event::supports).toList())).toList();
        });
    }

    /** 검색은 관리 목록 상한과 추가 검색 여부 판정을 위한 한 건까지로 제한한다. */
    public List<Option> options(Source source,String keyword) {
        if (keyword.length()>144) throw SafeFailure.invalid("keyword","검색어를 줄여 주세요.");
        return guard.readScoped(AlertRule.TYPE.menu()+":edit",actor->{
            var term=keyword.strip().toLowerCase(Locale.ROOT);
            var current=authority.operating(actor);
            var kind=switch (source) {
                case GROUP -> ConfigurationKind.ALERT_CHANNEL;
                case API -> ConfigurationKind.TRADE;
                case CHANNEL,HEALTH -> ConfigurationKind.ADAPTER;
            };
            return current.items().values().stream()
                    .filter(item->item.type().kind()==kind && item.document().enabled()
                            && actor.scope(item.type().menu()+":view").allows(item.id()))
                    .flatMap(item->choices(source,item))
                    .filter(row->(row.code()+" "+row.name()).toLowerCase(Locale.ROOT).contains(term))
                    .sorted(Comparator.comparing(row->row.code())).limit(ListQuery.MAX_SIZE+1L).toList();
        });
    }

    private static Stream<Option> choices(Source source,ConfigurationItem<?> item) {
        if (item.document() instanceof ConfigurationTopology.Adapter adapter)
            return adapter.channelStream().filter(channel->channel.enabled()
                    && (source!=Source.HEALTH || channel instanceof ConfigurationTopology.HttpSender))
                    .<Option>map(channel->new Option(item.code()+"/"+channel.key(),adapter.name()+" · "+channel.name()));
        if (source==Source.GROUP && !(item.document() instanceof AlertDestination.Group)) return Stream.empty();
        return Stream.<Option>of(new Option(item.code(),item.document().name()));
    }
}
