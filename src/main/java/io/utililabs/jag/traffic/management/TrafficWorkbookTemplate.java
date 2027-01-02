package io.utililabs.jag.traffic.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.traffic.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 정책별 하나의 제한 행만 허용한다. 빈 칸과 숫자 0을 구분해 수정 파일의 의미를 유지한다. */
public final class TrafficWorkbookTemplate implements SettingsTemplate<@NonNull TrafficDocument> {
    private static final @NonNull Column ID=new Column("id","정책 ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","GLOBAL과 CAPACITY_GROUP은 대상 ID를 비우세요. 공유 그룹 ID는 API와 송신 ADAPTER에 지정합니다.",
            List.<Column>of(ID,new Column("name","정책 이름",34),new Column("scope","적용 범위",24),
                    new Column("enabled","사용 여부",15),new Column("target","대상 ID",28),new Column("group","공유 그룹 ID",26)),
            List.of("TRF-ORD-001","주문 송신","API","사용","TRX-ORD-0001",""),
            Set.of("id"),Set.of("target","group")),
        new Tab("LIMIT","정책당 한 행입니다. 기간은 1000 또는 60000ms입니다. 엄격 상한과 할당량은 미사용 시 비우고 대기는 WAIT일 때만 지정하세요.",
            List.<Column>of(ID,number("rate","기간당 허용 단위"),number("periodMs","기간(ms)"),number("burst","순간 허용 단위"),
                number("cost","요청 비용"),number("rollingSecond","최근 1초 상한(건)"),number("rollingMinute","최근 60초 상한(건)"),
                new Column("daily","일 할당량(단위)",24),new Column("monthly","월 할당량(단위)",24),new Column("zone","기준 시간대",26),
                number("concurrency","최대 동시 처리"),new Column("overflow","초과 처리",18),number("queue","대기열 상한(건)"),
                number("waitMs","대기 제한(ms)"),new Column("requestBytes","요청 상한(byte)",24),new Column("responseBytes","응답 상한(byte)",24),
                number("headerBytes","헤더 상한(byte)"),number("headerCount","헤더 개수"),number("recover","회복률(%)"),
                number("warning","경고율(%)"),number("danger","위험률(%)"),number("consecutive","연속 관측 수"),
                number("minSamples","최소 표본"),number("cooldownMs","회복 대기(ms)"),new Column("trustTargetQueue","대상 큐 신뢰",20)),
            List.of("TRF-ORD-001","100","1000","120","1","125","","","","","20","REJECT","","","65536","65536",
                    "8192","32","60","75","90","3","10","30000","미사용"),
            Set.of("id"),Set.of("rollingSecond","rollingMinute","daily","monthly","zone","queue","waitMs"),List.of("id")));

    private final TrafficQuery query;
    /** 목록과 같은 조회 범위와 조건을 적용한다. */
    public TrafficWorkbookTemplate(TrafficQuery query) { this.query=query; }

    private static @NonNull Column number(String key,String title) { return new Column(key,title,24,true); }

    @Override public ConfigurationType<@NonNull TrafficDocument> type() { return TrafficDocument.POLICY; }
    @Override public ConfigurationType<@NonNull TrafficDocument> typeFor(Row row) {
        return row.choice("scope",TrafficDocument.Scope.class)==TrafficDocument.Scope.CAPACITY_GROUP
                ?TrafficDocument.GROUP:TrafficDocument.POLICY;
    }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public String title() { return query.title(); }
    @Override public List<Selection<@NonNull TrafficDocument>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(row->new Selection<>(
                "CAPACITY_GROUP".equals(row.scope())?TrafficDocument.GROUP:TrafficDocument.POLICY,row.code())).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull TrafficDocument doc) {
        var v=doc.limits();
        var r=v.recovery();
        var data=List.of(id,doc.name(),doc.scope().name(),flag(doc.enabled()),text(doc.target()),text(doc.group()));
        var limit=List.of(id,text(v.rate()),text(v.periodMs()),text(v.burst()),text(v.cost()),text(v.rollingSecond()),
                text(v.rollingMinute()),text(v.daily()),text(v.monthly()),text(v.zone()),text(v.concurrency()),
                v.overflow().name(),text(v.queue()),text(v.waitMs()),text(v.requestBytes()),text(v.responseBytes()),
                text(v.headerBytes()),text(v.headerCount()),text(r.recover()),text(r.warning()),text(r.danger()),
                text(r.consecutive()),text(r.minSamples()),text(r.cooldownMs()),flag(r.trustTargetQueue()));
        return Map.of("DATA",List.of(data),"LIMIT",List.of(limit));
    }

    private static String text(Object value) { return Objects.toString(value,""); }
    private static String optional(Row row,String key) { return row.get(key).isEmpty()?null:row.get(key); }
    private static Integer integer(Row row,String key) { return row.get(key).isEmpty()?null:row.integer(key); }
    private static Long quota(Row row,String key) {
        if (row.get(key).isEmpty()) return null;
        try { return Long.valueOf(row.required(key)); }
        catch (NumberFormatException invalid) { throw row.error(key,"할당량은 양의 정수로 입력하세요."); }
    }

    @Override public @NonNull TrafficDocument assemble(Row parent,Map<String,List<Row>> children) {
        var limits=children.getOrDefault("LIMIT",List.of());
        if (limits.size()!=1) throw parent.error("id","LIMIT에 정책당 한 행을 입력하세요.");
        var row=limits.getFirst();
        var recovery=new TrafficLimits.Recovery(row.integer("recover"),row.integer("warning"),row.integer("danger"),
                row.integer("consecutive"),row.integer("minSamples"),row.integer("cooldownMs"),row.flag("trustTargetQueue"));
        var value=new TrafficLimits(row.integer("rate"),row.integer("periodMs"),row.integer("burst"),row.integer("cost"),
                integer(row,"rollingSecond"),integer(row,"rollingMinute"),quota(row,"daily"),quota(row,"monthly"),
                optional(row,"zone"),row.integer("concurrency"),row.choice("overflow",TrafficLimits.Overflow.class),
                integer(row,"queue"),integer(row,"waitMs"),row.bytes("requestBytes"),row.bytes("responseBytes"),
                row.integer("headerBytes"),row.integer("headerCount"),recovery);
        return new TrafficDocument(parent.required("name"),parent.flag("enabled"),parent.choice("scope",TrafficDocument.Scope.class),
                optional(parent,"target"),optional(parent,"group"),value);
    }
}
