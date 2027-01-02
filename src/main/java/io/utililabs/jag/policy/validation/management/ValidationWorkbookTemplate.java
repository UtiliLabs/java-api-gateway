package io.utililabs.jag.policy.validation.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValidationDocument.*;
import io.utililabs.jag.policy.ValueItemDocument.Direction;
import io.utililabs.jag.policy.ValueItemDocument.Unit;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 검증 규칙의 업무 ID와 두 단계 순서를 분리한다. 허용값과 식의 문자열은 구분자로 분할하지 않는다. */
public final class ValidationWorkbookTemplate implements SettingsTemplate<@NonNull ValidationDocument> {
    private static final @NonNull Column ID=new Column("id","규칙 ID",26);
    private static final @NonNull Column ORDER=new Column("order","조건 순서",14,true);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","요청은 REQUEST, 응답은 RESPONSE입니다. 명령을 지정할 때 명령 항목을 입력하세요.",
                List.<Column>of(ID,new Column("name","규칙 이름",32),new Column("direction","방향",16),
                        new Column("command","명령 항목",26),new Column("cost","비용 한도",15,true),
                        new Column("enabled","사용 여부",16),new Column("description","설명",45)),
                List.of("VAL-ORD-001","주문 상태 확인","REQUEST","","1000","사용",""),
                Set.of("id"),Set.of("command","description")),
        new Tab("CONDITION","순서는 1부터 연속으로 입력합니다. 명령코드는 쉼표로 구분합니다. 정확한 길이는 최대 길이에 입력합니다.",
                List.<Column>of(ID,ORDER,new Column("item","검사 항목",26),new Column("commands","명령코드",30),
                        new Column("when","적용 조건 항목",26),new Column("op","적용 연산",18),new Column("value","비교값",22),
                        new Column("kind","검사 유형",22),new Column("argument","타입 / 패턴 / 결합 방식 / CEL",48),
                        new Column("min","최소 길이",14,true),new Column("max","최대 길이",14,true),
                        new Column("unit","길이 단위",15),new Column("error","오류 코드",22),new Column("message","메시지",44)),
                List.of("VAL-ORD-001","1","HDR-ORD-001","","","","","ALLOWED","","","","","ORD01","주문 상태를 확인하세요."),
                Set.of("id","order"),Set.of("commands","when","op","value","argument","min","max","unit")),
        new Tab("DETAIL","ALLOWED는 값, COMPOSITE는 항목·연산·비교값, CEL은 참조 항목을 한 줄에 하나씩 입력합니다.",
                List.<Column>of(ID,ORDER,new Column("index","상세 순서",14,true),new Column("item","항목",26),
                        new Column("op","연산",18),new Column("value","값",40)),
                List.of("VAL-ORD-001","1","1","","","OPEN"),Set.of("id","order","index"),Set.of("item","op","value")));
    private final ValidationQuery query;

    /** 목록의 검색 범위와 같은 조회기를 사용한다. */
    public ValidationWorkbookTemplate(ValidationQuery query) { this.query=query; }
    @Override public ConfigurationType<@NonNull ValidationDocument> type() { return ValidationDocument.TYPE; }
    @Override public String title() { return query.title(); }
    @Override public List<Tab> tabs() { return TABS; }

    @Override public List<Selection<@NonNull ValidationDocument>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(r->new Selection<>(type(),r.code())).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull ValidationDocument doc) {
        var data=List.of(id,doc.name(),doc.direction().name(),text(doc.commandItem()),text(doc.costLimit()),
                flag(doc.enabled()),text(doc.description()));
        var rows=new ArrayList<List<String>>();
        var extra=new ArrayList<List<String>>();
        for (var rule:doc.rules()) {
            String order=text(rows.size()+1);
            var when=rule.when();
            var args=switch (rule.condition()) {
                case Required _ -> List.of("REQUIRED","","","","");
                case TypeCheck type -> List.of("TYPE",type.type().name(),"","","");
                case Regex regex -> List.of("REGEX",regex.pattern(),"","","");
                case Exact exact -> List.of("EXACT_LENGTH","","",text(exact.length()),exact.unit().name());
                case Range range -> List.of("LENGTH","",text(range.min()),text(range.max()),range.unit().name());
                case Allowed allowed -> {
                    int index=0;
                    for (var value:allowed.values()) extra.add(List.of(id,order,text(++index),"","",value));
                    yield List.of("ALLOWED","","","","");
                }
                case Composite group -> {
                    int index=0;
                    for (var t:group.terms()) extra.add(List.of(id,order,text(++index),t.item(),t.op().name(),text(t.value())));
                    yield List.of("COMPOSITE",group.logic().name(),"","","");
                }
                case Advanced cel -> {
                    int index=0;
                    for (var item:cel.references()) extra.add(List.of(id,order,text(++index),item,"",""));
                    yield List.of("CEL",cel.expression(),"","","");
                }
            };
            var row=new ArrayList<>(List.of(id,order,rule.item(),String.join(",",rule.commands()),
                    when==null?"":when.item(),when==null?"":when.op().name(),when==null?"":text(when.value())));
            row.addAll(args);
            row.add(rule.errorCode());
            row.add(rule.message());
            rows.add(List.copyOf(row));
        }
        return Map.of("DATA",List.of(data),"CONDITION",List.copyOf(rows),"DETAIL",List.copyOf(extra));
    }

    private static String text(Object value) { return Objects.toString(value,""); }

    @Override public @NonNull ValidationDocument assemble(Row parent,Map<String,List<Row>> children) {
        var rows=ordered(children.getOrDefault("CONDITION",List.of()),"order");
        if (rows.isEmpty()) throw parent.error("id","CONDITION에 검사 조건을 입력하세요.");
        var details=new HashMap<Integer,List<Row>>();
        for (var child:children.getOrDefault("DETAIL",List.of())) {
            int order=child.integer("order");
            if (order<1 || order>rows.size()) throw child.error("order","연결할 조건이 없습니다.");
            details.computeIfAbsent(order,_ -> new ArrayList<>()).add(child);
        }
        var rules=new ArrayList<Rule>();
        for (var row:rows) {
            var parts=ordered(details.getOrDefault(row.integer("order"),List.of()),"index");
            Term when=null;
            if (row.get("when").isEmpty()) empty(row,"op","value");
            else when=term(row,"when");
            var commands=row.get("commands").isEmpty()?List.<String>of():
                    Arrays.stream(row.get("commands").split(",",-1)).map(word->word.strip()).toList();
            rules.add(new Rule(row.required("item"),commands,when,condition(row,parts),row.required("error"),row.required("message")));
        }
        return new ValidationDocument(parent.required("name"),parent.flag("enabled"),parent.choice("direction",Direction.class),
                optional(parent,"description"),optional(parent,"command"),parent.integer("cost"),rules);
    }

    private static List<Row> ordered(List<Row> rows,String key) {
        var result=new TreeMap<Integer,Row>();
        for (var row:rows) {
            int position=row.integer(key);
            if (position<1 || position>rows.size() || result.putIfAbsent(position,row)!=null)
                throw row.error(key,"1부터 중복이나 누락 없이 입력하세요.");
        }
        return List.copyOf(result.values());
    }

    private static String optional(Row row,String key) { return row.get(key).isEmpty()?null:row.get(key); }

    private static void empty(Row row,String... keys) {
        for (var key:keys) if (!row.get(key).isEmpty()) throw row.error(key,"이 조건에서는 사용하지 않는 열입니다.");
    }

    private static Term term(Row row,String key) {
        return new Term(row.required(key),row.choice("op",Operator.class),optional(row,"value"));
    }

    private static Condition condition(Row row,List<Row> parts) {
        String kind=row.required("kind");
        if (!Set.of("COMPOSITE","ALLOWED","CEL").contains(kind) && !parts.isEmpty())
            throw parts.getFirst().error("order","이 조건에는 상세 행을 연결할 수 없습니다.");
        if (!"LENGTH".equals(kind)) empty(row,"min");
        if (!"LENGTH".equals(kind) && !"EXACT_LENGTH".equals(kind)) empty(row,"max","unit");
        if (!Set.of("TYPE","REGEX","COMPOSITE","CEL").contains(kind)) empty(row,"argument");
        return switch (kind) {
            case "REQUIRED" -> new Required();
            case "TYPE" -> new TypeCheck(row.choice("argument",DataType.class));
            case "REGEX" -> new Regex(row.required("argument"));
            case "LENGTH" -> new Range(row.integer("min"),row.integer("max"),row.choice("unit",Unit.class));
            case "EXACT_LENGTH" -> new Exact(row.integer("max"),row.choice("unit",Unit.class));
            case "COMPOSITE" -> new Composite(row.choice("argument",Logic.class),parts.stream().map(p->term(p,"item")).toList());
            case "ALLOWED" -> new Allowed(parts.stream().map(p->{ empty(p,"item","op"); return p.required("value"); }).toList());
            case "CEL" -> new Advanced(row.required("argument"),parts.stream().map(p->{ empty(p,"op","value"); return p.required("item"); }).toList());
            default -> throw row.error("kind","검사 유형을 확인하세요.");
        };
    }
}
