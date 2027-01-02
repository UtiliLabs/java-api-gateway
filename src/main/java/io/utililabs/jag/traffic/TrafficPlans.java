package io.utililabs.jag.traffic;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.traffic.TrafficDocument.Scope;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 승인·기동 때 적용 가능한 범위와 그룹을 검사한다. 실행 중에는 한도별 카운터 키가 바뀌지 않도록 객체 ID를 쓴다. */
public final class TrafficPlans implements SnapshotContributor<TrafficPlans.Compiled> {
    /** 대상이 없는 전체 범위는 별도 키를 가지며, 같은 대상이어도 수신과 송신은 구분한다. */
    public record Key(Scope scope,String target) {}
    /** 정책과 그룹의 버전을 따로 고정한다. */
    public record Bound(UUID id,UUID version,TrafficLimits limits) {}
    /** 같은 공유 그룹을 여러 범위로 참조해도 허가 계산에서 한 번만 사용한다. */
    public record Compiled(Map<Key,List<Bound>> byTarget) {
        public Compiled {
            var frozen=new HashMap<Key,List<Bound>>();
            byTarget.forEach((key,value)->frozen.put(key,List.copyOf(value)));
            byTarget=Map.copyOf(frozen);
        }

        /** 적용할 범위를 합친 뒤 대상별로 동일한 잠금 순서를 제공한다. */
        public List<Bound> resolve(Collection<Key> keys) {
            var limits=new TreeMap<UUID,Bound>();
            for (var key:keys) for (var bound:byTarget.getOrDefault(key,List.of()))
                limits.put(bound.id(),bound);
            return List.copyOf(limits.values());
        }
    }

    @Override public Class<@NonNull Compiled> part() { return Compiled.class; }

    @Override public Compiled contribute(SnapshotDraft draft) {
        var result=new HashMap<Key,List<Bound>>();
        for (var type:List.of(TrafficDocument.GROUP,TrafficDocument.POLICY)) {
            for (var item:draft.all(type)) {
                var doc=item.document();
                if (!type.equals(doc.definition())) {
                    draft.reject(item,"정책과 공유 용량 그룹의 저장 유형이 일치하지 않습니다.");
                    continue;
                }
                if (doc.limits().zone()!=null) {
                    var book=draft.part(CodeBook.class);
                    if (book.codes("TIME_ZONE").stream().noneMatch(code->doc.limits().zone().equals(book.name("TIME_ZONE",code)))) {
                        draft.reject(item,"등록된 기준 시간대를 선택하세요.");
                        continue;
                    }
                }
                if (!doc.enabled()) continue;
                if (type==TrafficDocument.GROUP) continue;
                if (!directionMatches(draft,doc)) {
                    draft.reject(item,"적용 범위의 수신·송신 방향에 맞는 통신 설정이 필요합니다.");
                    continue;
                }
                var key=new Key(doc.scope(),doc.target());
                var applicable=result.computeIfAbsent(key,_->new ArrayList<>());
                applicable.add(bind(item));
                if (doc.group()==null) continue;
                var group=draft.find(TrafficDocument.GROUP,doc.group()).orElse(null);
                if (group==null || !group.document().enabled()) {
                    draft.reject(item,"사용 중인 공유 용량 그룹을 지정하세요.");
                } else if (exceeds(doc.limits(),group.document().limits())) {
                    draft.reject(item,"개별 한도가 공유 그룹의 동시 처리 또는 같은 기간의 엄격 상한을 초과합니다.");
                } else applicable.add(bind(group));
            }
        }
        return new Compiled(result);
    }

    private static Bound bind(ConfigurationItem<@NonNull TrafficDocument> item) {
        return new Bound(item.id(),item.version(),item.document().limits());
    }

    // Adapter 전체를 중지하더라도 설정·참조는 유지한다. 재개 시 같은 한도가 적용돼야 한다.
    private static boolean directionMatches(SnapshotDraft draft,TrafficDocument doc) {
        if (doc.scope()!=Scope.ADAPTER && doc.scope()!=Scope.SOURCE) return true;
        return draft.find(ConfigurationKind.ADAPTER,doc.target()).map(item->ConfigurationTopology.adapter(item).channelStream()
                .anyMatch(channel->doc.scope()==Scope.SOURCE?channel instanceof ConfigurationTopology.HttpReceiver:
                        channel instanceof ConfigurationTopology.HttpSender)).orElse(false);
    }

    // 서로 다른 기간이나 비용 단위는 환산하지 않는다. 공유 잔여는 실행 시 함께 차감한다.
    static boolean exceeds(TrafficLimits child,TrafficLimits group) {
        return child.concurrency()>group.concurrency() || greater(child.rollingSecond(),group.rollingSecond())
                || greater(child.rollingMinute(),group.rollingMinute());
    }

    private static boolean greater(Integer child,Integer parent) {
        return child!=null && parent!=null && child>parent;
    }
}
