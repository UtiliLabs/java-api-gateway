package io.utililabs.jag.traffic;

import io.utililabs.jag.configuration.SettingsTemplate;
import io.utililabs.jag.traffic.management.TrafficWorkbookTemplate;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 편집 파일의 누락·정밀도와 여러 범위에서 같은 공유 그룹을 참조한 경우를 검증한다. */
class TrafficPolicyTest {
    private final TrafficWorkbookTemplate template=new TrafficWorkbookTemplate(null);

    private static SettingsTemplate.Row row(SettingsTemplate.Tab tab,List<String> values) {
        var cells=new HashMap<String,String>();
        for (int i=0;i<tab.columns().size();i++) cells.put(tab.columns().get(i).key(),values.get(i));
        return new SettingsTemplate.Row(tab.name(),2,cells);
    }

    private @org.jspecify.annotations.NonNull TrafficDocument example(Map<String,String> changes) {
        var data=template.tabs().getFirst();
        var limit=template.tabs().getLast();
        var parent=row(data,data.example());
        var values=new HashMap<>(row(limit,limit.example()).cells());
        values.putAll(changes);
        return template.assemble(parent,Map.of("LIMIT",List.<SettingsTemplate.Row>of(new SettingsTemplate.Row("LIMIT",2,values))));
    }

    @Test void roundTrip() {
        var document=example(Map.of("monthly","1234567890123456","zone","Asia/Seoul","overflow","WAIT",
                "waitMs","750","queue","10","rollingSecond",""));
        var sheets=template.flatten("TRF-ORD-001",document);
        var parent=row(template.tabs().getFirst(),sheets.get("DATA").getFirst());
        var child=row(template.tabs().getLast(),sheets.get("LIMIT").getFirst());
        assertEquals(document,template.assemble(parent,Map.of("LIMIT",List.<SettingsTemplate.Row>of(child))));
        assertNull(document.limits().rollingSecond());
        assertThrows(io.utililabs.jag.shared.SafeFailure.class,()->template.assemble(parent,Map.of("LIMIT",List.<SettingsTemplate.Row>of(child,child))));
    }

    @Test void rejectHiddenOrContradictoryLimits() {
        assertThrows(IllegalArgumentException.class,()->example(Map.of("rollingSecond","0")));
        assertThrows(IllegalArgumentException.class,()->example(Map.of("overflow","WAIT")));
        assertThrows(IllegalArgumentException.class,()->example(Map.of("queue","1")));
        assertThrows(IllegalArgumentException.class,()->example(Map.of("warning","60")));
        assertThrows(IllegalArgumentException.class,()->example(Map.of("daily","100")));
        assertThrows(IllegalArgumentException.class,()->example(Map.of("monthly","9007199254740992","zone","UTC")));
    }

    @Test void countSharedGroupOnce() {
        var api=new TrafficPlans.Key(TrafficDocument.Scope.API,"TRX-ORD-0001");
        var adapter=new TrafficPlans.Key(TrafficDocument.Scope.ADAPTER,"ADH-0010");
        var group=example(Map.of()).limits();
        var bound=new TrafficPlans.Bound(UUID.randomUUID(),UUID.randomUUID(),group);
        var plans=new TrafficPlans.Compiled(Map.<TrafficPlans.Key,List<TrafficPlans.Bound>>of(api,List.<TrafficPlans.Bound>of(bound),adapter,List.<TrafficPlans.Bound>of(bound)));
        assertEquals(List.<TrafficPlans.Bound>of(bound),plans.resolve(List.<TrafficPlans.Key>of(api,adapter)));
        assertTrue(TrafficPlans.exceeds(example(Map.of("concurrency","21")).limits(),group));
        assertFalse(TrafficPlans.exceeds(example(Map.of("rollingMinute","200")).limits(),group));
    }
}
