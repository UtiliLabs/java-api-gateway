package io.utililabs.jag.notification.rule;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.notification.channel.AlertDestination;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 적용된 세대 안에서만 전달 경로를 결정한다. 적재 중 외부 통신·주소 복호화는 하지 않는다. */
public final class AlertPlans implements SnapshotContributor<AlertPlans.Compiled> {
    /** 그룹 이름이나 주소가 바뀌어도 다른 세대의 전달 채널과 혼합하지 않는다. */
    public record Route(UUID version,AlertRule condition,UUID group,List<UUID> members,List<UUID> channels) {
        public Route { members=List.copyOf(members);channels=List.copyOf(channels); }
    }

    /** 경보 평가기는 해당 이벤트에 등록한 규칙만 조회한다. */
    public record Compiled(Map<AlertEvent,List<Route>> routes) {
        public Compiled {
            var copy=new HashMap<AlertEvent,List<Route>>();
            routes.forEach((event,list)->copy.put(event,List.copyOf(list)));
            routes=Map.copyOf(copy);
        }
    }

    @Override public Class<@NonNull Compiled> part() { return Compiled.class; }

    @Override public Compiled contribute(SnapshotDraft draft) {
        var routes=new HashMap<AlertEvent,List<Route>>();
        var channels=new HashMap<UUID,List<UUID>>();
        for (var item:draft.all(AlertDestination.TYPE)) {
            var secret=item.secret();
            if (item.document() instanceof AlertDestination.Group group) {
                if (secret!=null) draft.reject(item,"수신 그룹에는 보호 값을 저장할 수 없습니다.");
                channels.put(item.version(),resolve(draft,item,group));
            } else if (secret==null || secret.length==0) {
                draft.reject(item,"전달 채널의 보호된 접속 정보가 필요합니다.");
            }
        }
        var events=draft.part(CodeBook.class).codes("ALERT_EVENT");
        for (var item:draft.all(AlertRule.TYPE)) {
            var rule=item.document();
            var group=draft.find(AlertDestination.TYPE,rule.group()).orElse(null);
            if (item.secret()!=null) draft.reject(item,"발송 규칙에는 보호 값을 저장할 수 없습니다.");
            if (group==null || !(group.document() instanceof AlertDestination.Group selected)
                    || rule.enabled() && !group.document().enabled()) {
                draft.reject(item,"사용할 수 있는 수신 그룹을 선택하세요.");
                continue;
            }
            if (!target(draft,rule)) draft.reject(item,"감시 대상과 통신 설정을 확인하세요.");
            if (!rule.enabled()) continue;
            if (!events.contains(rule.event().name())) draft.reject(item,"사용 중인 이벤트를 선택하세요.");
            routes.computeIfAbsent(rule.event(),_->new ArrayList<>())
                    .add(new Route(item.version(),rule,group.version(),selected.members(),channels.get(group.version())));
        }
        return new Compiled(routes);
    }

    private static List<UUID> resolve(SnapshotDraft draft,ConfigurationItem<@NonNull AlertDestination> item,
                                      AlertDestination.Group group) {
        var versions=new ArrayList<UUID>();
        for (String code:group.channels()) {
            var channel=draft.find(AlertDestination.TYPE,code).orElse(null);
            if (channel==null || !(channel.document() instanceof AlertDestination.Channel)
                    || group.enabled() && !channel.document().enabled()) {
                draft.reject(item,"수신 그룹의 전달 채널을 확인하세요.");
            } else versions.add(channel.version());
        }
        return List.copyOf(versions);
    }

    private static boolean target(SnapshotDraft draft,AlertRule rule) {
        // 운영 중 Adapter 전체를 일시 중지해도 감시 규칙은 보존한다. 검사 미실행은 결측으로 처리한다.
        return switch (rule.scope()) {
            case ALL -> true;
            case API -> draft.find(ConfigurationKind.TRADE,rule.target()).isPresent();
            case CHANNEL -> draft.find(ConfigurationKind.ADAPTER,rule.target()).map(item->ConfigurationTopology.adapter(item).channelStream()
                    .anyMatch(channel->channel.key().equals(rule.channel())
                            && (rule.event()!=AlertEvent.HEALTH_FAIL || channel instanceof ConfigurationTopology.HttpSender)
                            && rule.event()!=AlertEvent.TCP_POLL_FAIL)).orElse(false);
        };
    }
}
