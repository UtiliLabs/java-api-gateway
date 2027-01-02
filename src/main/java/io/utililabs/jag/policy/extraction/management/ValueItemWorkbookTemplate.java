package io.utililabs.jag.policy.extraction.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.ValueItemDocument.*;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 엑셀에서 행 위치를 바꿔도 명시한 추출 순서가 유지된다. 전문·실제 추출값은 포함하지 않는다. */
public final class ValueItemWorkbookTemplate implements SettingsTemplate<@NonNull ValueItemDocument> {
    private static final @NonNull Column ID=new Column("id","항목 ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
            new Tab("DATA","허용 용도 코드는 쉼표로 구분합니다. 보호 항목은 로그에 연결할 수 없습니다.",
                    List.<Column>of(ID,new Column("name","항목 이름",32),new Column("direction","방향",16),
                            new Column("valueType","타입",16),new Column("purposes","허용 용도",38),new Column("sensitivity","민감도",18),
                            new Column("maxLength","최대 문자 수",18,true),new Column("enabled","사용 여부",16),
                            new Column("description","설명",48),new Column("required","필수 여부",16),
                            new Column("override","거래별 재정의",20)),
                    List.of("HDR-ORD-001","주문 추적 번호","REQUEST","STRING","TRACE_ID","NORMAL","100","사용","","OPTIONAL","INHERIT"),
                    Set.of("id"),Set.of("description")),
            new Tab("SELECTOR","항목별 1부터 연속 순번입니다. HEADER는 이름, JSON은 /order/id 또는 $.order.id, XML은 /order/id와 선택 URI. FIXED·DELIMITED·TEXT는 문자셋 필수. FIXED 위치는 0부터, 구분자 필드 순번은 1부터, TEXT는 추출 위치에 패턴, IDENTITY는 client_id 또는 claim.이름 입력.",
                    List.<Column>of(ID,new Column("order","순서",12,true),new Column("format","출처",18),
                            new Column("location","추출 위치",42),new Column("charset","문자셋",16),
                            new Column("offset","시작 위치",16,true),new Column("length","길이",18,true),
                            new Column("unit","길이 단위",16),new Column("namespace","XML Namespace",40),
                            new Column("delimiter","구분자",14),new Column("index","필드 순번",16,true),
                            new Column("escape","이스케이프",18),new Column("quote","따옴표",14),
                            new Column("missing","누락 처리",16),new Column("multiple","다중값 처리",18)),
                    List.of("HDR-ORD-001","1","HEADER","X-Order-Id","","","","","","","","","","NEXT","ERROR"),
                    Set.of("id","order"),Set.of("location","charset","offset","length","unit","namespace","delimiter","index","escape","quote")));
    private final ValueItemQuery query;

    /** 목록 검색과 같은 권한 조건을 사용하는 조회기를 연결한다. */
    public ValueItemWorkbookTemplate(ValueItemQuery query) { this.query=query; }
    @Override public ConfigurationType<@NonNull ValueItemDocument> type() { return ValueItemDocument.TYPE; }
    @Override public String title() { return query.title(); }
    @Override public List<Tab> tabs() { return TABS; }

    @Override public List<Selection<@NonNull ValueItemDocument>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(r->new Selection<>(type(),r.code())).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull ValueItemDocument doc) {
        var data=List.of(id,doc.name(),doc.direction(),doc.valueType().name(),String.join(",",doc.purposes()),
                (doc.secret()?Sensitivity.PROTECTED:Sensitivity.NORMAL).name(),Integer.toString(doc.maxLength()),flag(doc.enabled()),
                Objects.toString(doc.description(),""),doc.required().name(),doc.override().name());
        var rows=new ArrayList<List<String>>();
        for (var s:doc.selectors()) {
            boolean fixed=s.format()==Format.FIXED;
            var spec=s.delimited();
            rows.add(List.of(id,Integer.toString(rows.size()+1),s.format().name(),Objects.toString(s.location(),""),
                    Objects.toString(s.charset(),""),fixed?Integer.toString(s.offset()):"",fixed?Integer.toString(s.length()):"",
                    fixed?s.unit().name():"",Objects.toString(s.namespace(),""),
                    spec==null?"":spec.delimiter(),spec==null?"":Integer.toString(spec.index()),
                    spec==null?"":Objects.toString(spec.escape(),""),spec==null?"":Objects.toString(spec.quote(),""),
                    s.missing().name(),s.multiple().name()));
        }
        return Map.of("DATA",List.of(data),"SELECTOR",List.copyOf(rows));
    }

    @Override public @NonNull ValueItemDocument assemble(Row parent,Map<String,List<Row>> children) {
        var rows=children.getOrDefault("SELECTOR",List.of());
        if (rows.isEmpty()) throw parent.error("id","SELECTOR에 추출 위치를 입력하세요.");
        var ordered=new TreeMap<Integer,Selector>();
        for (var row:rows) {
            int order=row.integer("order");
            if (order<1 || order>rows.size() || ordered.containsKey(order))
                throw row.error("order","항목마다 1부터 중복이나 누락 없이 입력하세요.");
            var location=selector(row);
            ordered.put(order,new Selector(location.format(),location.location(),location.charset(),location.offset(),
                    location.length(),location.unit(),location.namespace(),location.delimited(),
                    row.choice("missing",Missing.class),row.choice("multiple",Multiple.class)));
        }
        var purposes=new TreeSet<String>();
        for (var raw:parent.required("purposes").split(",",-1)) {
            try {
                if (!purposes.add(Purpose.valueOf(raw.strip()).name()))
                    throw parent.error("purposes","허용 용도가 중복되었습니다.");
            } catch (IllegalArgumentException invalid) {
                throw parent.error("purposes","허용 용도 코드를 확인하세요. "+Arrays.toString(Purpose.values()));
            }
        }
        return new ValueItemDocument(parent.required("name"),parent.flag("enabled"),
                parent.choice("direction",Direction.class).name(),purposes,
                parent.choice("sensitivity",Sensitivity.class)==Sensitivity.PROTECTED,parent.integer("maxLength"),
                List.copyOf(ordered.values()),parent.choice("valueType",ValueType.class),parent.get("description"),
                parent.choice("required",Requirement.class),parent.choice("override",OverrideRule.class));
    }

    private static Selector selector(Row row) {
        var format=row.choice("format",Format.class);
        if (format!=Format.XML && !row.get("namespace").isBlank())
            throw row.error("namespace","XML에서만 입력하세요.");
        if (format!=Format.DELIMITED) {
            for (var key:List.of("delimiter","index","escape","quote"))
                if (!row.get(key).isEmpty()) throw row.error(key,"구분자에서만 입력하세요.");
        }
        if (format==Format.FIXED) {
            if (!row.get("location").isBlank()) throw row.error("location","고정길이는 시작 위치와 길이를 사용합니다.");
            return new Selector(format,null,row.required("charset"),row.integer("offset"),row.integer("length"),row.choice("unit",Unit.class));
        }
        for (var key:List.of("offset","length","unit"))
            if (!row.get(key).isBlank()) throw row.error(key,"고정길이에서만 입력하세요.");
        if (format==Format.DELIMITED) {
            if (!row.get("location").isBlank()) throw row.error("location","구분자 형식은 필드 순번을 사용합니다.");
            var spec=new Delimited(row.required("delimiter"),row.integer("index"),row.get("escape"),row.get("quote"));
            return new Selector(format,null,row.required("charset"),0,0,null,null,spec);
        }
        if (format==Format.TEXT) return new Selector(format,row.required("location"),row.required("charset"),0,0);
        if (!row.get("charset").isBlank()) throw row.error("charset","이 출처에는 문자셋을 지정할 수 없습니다.");
        return new Selector(format,row.required("location"),null,0,0,null,row.get("namespace"));
    }
}
