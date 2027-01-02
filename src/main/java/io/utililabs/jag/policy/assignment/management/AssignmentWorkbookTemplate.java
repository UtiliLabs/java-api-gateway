package io.utililabs.jag.policy.assignment.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.AssignmentDocument;
import io.utililabs.jag.policy.AssignmentDocument.*;
import io.utililabs.jag.policy.ValueItemDocument.Direction;
import io.utililabs.jag.policy.ValidationDocument.Term;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;
import static io.utililabs.jag.policy.RuleSheet.*;

/** 적용 순서를 보존하고 전달 조건·위치·충돌 동작을 행별로 검사한다. */
public final class AssignmentWorkbookTemplate implements SettingsTemplate<@NonNull AssignmentDocument> {
    private static final @NonNull Column ID=new Column("id","정책 ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","요청 REQUEST 또는 응답 RESPONSE 중 하나를 선택합니다. 기본 전달 방식은 SAFE 또는 ALLOWLIST입니다.",
                List.<Column>of(ID,new Column("name","정책 이름",32),new Column("direction","방향",16),
                        new Column("base","기본 전달 방식",20),new Column("enabled","사용 여부",16),new Column("description","설명",45)),
                List.of("FWD-COM-001","추적 ID 전달","REQUEST","SAFE","사용",""),
                Set.of("id"),Set.of("description")),
        new Tab("RULE","1부터 연속으로 입력합니다. 이름 변경은 새 이름, 항목 출처는 추출 항목 ID를 입력하세요.",
                List.<Column>of(ID,new Column("order","규칙 순서",14,true),new Column("target","대상 위치",18),
                        new Column("selector","헤더명 / JSON 경로",36),new Column("action","동작",18),
                        new Column("rename","새 헤더명",28),new Column("source","값 출처",18),
                        new Column("item","추출 항목 ID",26),new Column("conflict","충돌 처리",18),
                        new Column("when","적용 조건 항목",26),new Column("op","비교 연산",16),new Column("value","비교값",26)),
                List.of("FWD-COM-001","1","HEADER","X-Global-Id","SET","","GID","","KEEP","","",""),
                Set.of("id","order"),Set.of("rename","item","when","op","value")));
    private final AssignmentQuery query;

    /** 목록의 검색 범위와 같은 조회기를 사용한다. */
    public AssignmentWorkbookTemplate(AssignmentQuery query) { this.query=query; }
    @Override public ConfigurationType<@NonNull AssignmentDocument> type() { return AssignmentDocument.TYPE; }
    @Override public String title() { return query.title(); }
    @Override public List<Tab> tabs() { return TABS; }

    @Override public List<Selection<@NonNull AssignmentDocument>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(r->new Selection<>(type(),r.code())).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull AssignmentDocument doc) {
        var data=List.of(id,doc.name(),doc.direction().name(),doc.base().name(),flag(doc.enabled()),text(doc.description()));
        var rows=new ArrayList<List<String>>();
        for (var rule:doc.rules()) {
            var when=rule.when();
            rows.add(List.of(id,text(rows.size()+1),rule.target().name(),rule.selector(),rule.action().name(),
                    text(rule.rename()),rule.source().name(),text(rule.item()),rule.conflict().name(),
                    when==null?"":when.item(),when==null?"":when.op().name(),when==null?"":text(when.value())));
        }
        return Map.<String,List<List<String>>>of("DATA",List.of(data),"RULE",rows);
    }

    private static String text(Object value) { return Objects.toString(value,""); }

    @Override public @NonNull AssignmentDocument assemble(Row parent,Map<String,List<Row>> children) {
        var rows=ordered(children.getOrDefault("RULE",List.of()),"order");
        if (rows.isEmpty()) throw parent.error("id","RULE에 전달 규칙을 입력하세요.");
        var rules=new ArrayList<Rule>();
        for (var row:rows) {
            Term when=null;
            if (row.get("when").isEmpty()) empty(row,"op","value");
            else when=term(row,"when");
            rules.add(new Rule(row.choice("target",Target.class),row.required("selector"),row.choice("action",Action.class),
                    optional(row,"rename"),row.choice("source",Source.class),optional(row,"item"),null,
                    row.choice("conflict",Conflict.class),when));
        }
        return new AssignmentDocument(parent.required("name"),parent.flag("enabled"),parent.choice("direction",Direction.class),
                optional(parent,"description"),parent.choice("base",Base.class),rules);
    }
}
