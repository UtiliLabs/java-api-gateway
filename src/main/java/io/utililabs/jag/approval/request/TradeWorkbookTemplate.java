package io.utililabs.jag.approval.request;

import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.apicatalog.TradeDocument.ChannelRef;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.SettingsTemplate;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import java.util.*;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 거래 부모와 다중 수신 설정을 구분한다. 메서드와 대상 경로를 요약 문자열에서 복원하지 않는다. */
public final class TradeWorkbookTemplate implements SettingsTemplate<TradeDocument> {
    private final TradeCandidateQuery query;
    private static final List<Tab> TABS = List.of(
        new Tab("DATA","메서드는 쉼표로 구분합니다. 전송 유형은 GENERAL, UPLOAD, DOWNLOAD입니다. 신규 TGT 경로 생략 시 SRC 경로를 씁니다.",List.of(
            new Column("id","거래 코드",24), new Column("name","거래 이름",32), new Column("enabled","사용 여부",14),
            new Column("inboundPath","SRC 경로",44), new Column("methods","HTTP 메서드",26),
            new Column("adapter","TGT Adapter ID",24),new Column("channel","TGT 통신 설정 키",26),
            new Column("targetPath","TGT 경로",44),new Column("transfer","전송 유형",22),
            new Column("requestBytes","요청 상한(바이트)",24,true),new Column("responseBytes","응답 상한(바이트)",24,true),
            new Column("timeoutMillis","응답 제한(ms)",20,true)),
            List.of("TRX-ORD-0001","주문 조회","사용","/orders","GET","ADH-0010","out","/api/orders","GENERAL","1024","65536","3000"),
            Set.of("id"),Set.of("targetPath")),
        new Tab("SRC","거래마다 수신 통신 설정을 한 행 이상 입력합니다. 신규 참조 순서는 행 키로 정합니다.",List.of(
            new Column("id","거래 코드",24),new Column("adapter","SRC Adapter ID",26),new Column("channel","SRC 통신 설정 키",26)),
            List.of("TRX-ORD-0001","ADH-0001","in"),Set.of("id"),Set.of(),List.of("adapter","channel")));
    /** 거래 목록과 같은 조회기를 사용한다. */
    public TradeWorkbookTemplate(TradeCandidateQuery query) { this.query=query; }
    @Override public ConfigurationType<TradeDocument> type() { return TradeDocument.TYPE; }
    @Override public String title() { return query.title(); }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public List<Selection<TradeDocument>> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(row->new Selection<>(type(),row.code())).toList();
    }
    @Override public Map<String,List<List<String>>> flatten(String id,TradeDocument doc) {
        var parent = List.of(id,doc.name(),flag(doc.enabled()),doc.inboundPath(),String.join(",",new TreeSet<>(doc.methods())),
                doc.target().adapter(),doc.target().channel(),Objects.toString(doc.targetPath(),""),doc.transfer().name(),
                Long.toString(doc.requestBytes()),Long.toString(doc.responseBytes()),Integer.toString(doc.timeoutMillis()));
        return Map.of("DATA",List.of(parent),"SRC",doc.sources().stream().map(r -> List.of(id,r.adapter(),r.channel())).toList());
    }
    @Override public TradeDocument assemble(Row parent,Map<String,List<Row>> children) {
        var target=new ChannelRef(parent.required("adapter"),parent.required("channel"));
        var sources=new LinkedHashSet<ChannelRef>();
        for (var row:children.getOrDefault("SRC",List.of())) {
            var source=new ChannelRef(row.required("adapter"),row.required("channel"));
            if (source.equals(target)) throw row.error("channel","수신과 송신에 같은 통신 설정을 사용할 수 없습니다.");
            if (!sources.add(source)) throw row.error("channel","같은 수신 통신 설정이 중복되었습니다.");
        }
        if (sources.isEmpty()) throw parent.error("id","SRC 시트에 수신 통신 설정을 입력하세요.");
        var methods = new TreeSet<String>();
        for (String word : parent.required("methods").split(",",-1)) {
            if (word.isBlank() || !methods.add(word.strip())) throw parent.error("methods","중복되거나 빈 메서드가 있습니다.");
        }
        String path = parent.get("targetPath");
        return new TradeDocument(parent.required("name"),parent.flag("enabled"),List.copyOf(sources),
                target,parent.required("inboundPath"),methods,
                path.isBlank()?null:path,parent.choice("transfer",TradeDocument.Transfer.class),
                parent.bytes("requestBytes"),parent.bytes("responseBytes"),parent.integer("timeoutMillis"));
    }
}
