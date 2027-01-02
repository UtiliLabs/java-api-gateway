package io.utililabs.jag.notification.rule.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.notification.rule.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 수신 그룹 ID만 참조하고 발송 채널의 주소·비밀을 읽거나 변경하지 않는다. */
public final class AlertRuleWorkbookTemplate implements SettingsTemplate<@NonNull AlertRule> {
    private static final @NonNull Column ID=new Column("id","규칙 ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","수신 그룹 ID는 기존 수신 대상을 지정하세요. 이 양식에서는 발송 규칙만 편집합니다.",
            List.<Column>of(ID,new Column("name","규칙 이름",34),new Column("event","이벤트",26),
                    new Column("group","수신 그룹 ID",26),new Column("enabled","사용 여부",15)),
            List.of("ALT-ORD-001","주문 응답 지연","LATENCY","GRP-ORD-001","사용"),Set.of("id"),Set.of()),
        new Tab("CONDITION","규칙당 한 행입니다. CHANNEL은 Adapter와 감시 통신 설정 ID를 함께 입력하세요. 반복 주기를 비우면 최초 발생만 알립니다.",
            List.<Column>of(ID,new Column("scope","대상 유형",16),new Column("target","거래 또는 Adapter ID",28),
                new Column("channel","감시 통신 설정 ID",26),new Column("severity","심각도",16),
                new Column("metric","자원 지표",16),new Column("threshold","임계값",16,true),
                new Column("window","측정 기간(분)",21,true),new Column("suppression","중복 억제(분)",21,true),
                new Column("repeat","지속 반복(초)",21,true),new Column("recovery","복구 알림",16),new Column("message","메시지",48)),
            List.of("ALT-ORD-001","API","TRX-ORD-0001","","WARN","","1000","5","30","","사용",""),
            Set.of("id"),Set.of("target","channel","metric","threshold","window","repeat","message"),List.of("id")));

    private final AlertRuleQuery query;
    /** 목록과 동일한 조회 조건 및 권한을 적용한다. */
    public AlertRuleWorkbookTemplate(AlertRuleQuery query) { this.query=query; }

    @Override public ConfigurationType<@NonNull AlertRule> type() { return AlertRule.TYPE; }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public String title() { return "알림 발송 규칙"; }
    @Override public List<Selection<@NonNull AlertRule>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(row->new Selection<>(type(),row.code())).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull AlertRule d) {
        var data=List.of(id,d.name(),d.event().name(),d.group(),flag(d.enabled()));
        var condition=List.of(id,d.scope().name(),text(d.target()),text(d.channel()),d.severity().name(),
                text(d.metric()),text(d.threshold()),units(d.windowMs(),60000),units(d.suppressionMs(),60000),
                units(d.repeatIntervalMs(),1000),flag(d.recovery()),text(d.message()));
        return Map.of("DATA",List.of(data),"CONDITION",List.of(condition));
    }

    private static String text(Object value) { return Objects.toString(value,""); }
    private static String units(Long ms,int factor) { return ms==null?"":Long.toString(ms/factor); }
    private static String optional(Row row,String key) { return row.get(key).isEmpty()?null:row.get(key); }

    @Override public @NonNull AlertRule assemble(Row parent,Map<String,List<Row>> children) {
        var conditions=children.getOrDefault("CONDITION",List.of());
        if (conditions.size()!=1) throw parent.error("id","CONDITION에 규칙당 한 행을 입력하세요.");
        var r=conditions.getFirst();
        return new AlertRule(parent.required("name"),parent.flag("enabled"),parent.choice("event",AlertEvent.class),
                parent.required("group"),r.choice("severity",AlertRule.Severity.class),r.choice("scope",AlertRule.Scope.class),
                optional(r,"target"),optional(r,"channel"),r.get("metric").isEmpty()?null:r.choice("metric",AlertRule.Metric.class),
                r.get("threshold").isEmpty()?null:r.integer("threshold"),r.get("window").isEmpty()?null:r.integer("window")*60000L,
                r.integer("suppression")*60000L,r.get("repeat").isEmpty()?null:r.integer("repeat")*1000L,
                r.flag("recovery"),optional(r,"message"));
    }
}
