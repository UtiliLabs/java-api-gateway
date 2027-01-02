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
        new Tab("RULE","1부터 연속으로 입력합니다. 이름 변경은 새 이름, FIXED는 일반 업무 문자열만 입력합니다. 비밀번호·토큰은 송신 인증에서 관리하세요.",
                List.<Column>of(ID,new Column("order","규칙 순서",14,true),new Column("target","대상 위치",18),
                        new Column("selector","헤더명 / JSON 경로",36),new Column("operation","전달 동작",18),
                        new Column("rename","새 헤더명",28),new Column("source","값 출처",18),
                        new Column("item","추출 항목 ID",26),new Column("fixed","고정값",28),new Column("conflict","충돌 처리",18),
                        new Column("when","적용 조건 항목",26),new Column("op","비교 연산",16),new Column("value","비교값",26)),
                List.of("FWD-COM-001","1","HEADER","X-Global-Id","SET","","GID","","","KEEP","","",""),
                Set.of("id","order"),Set.of("rename","item","fixed","when","op","value")));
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
                    text(rule.rename()),rule.source().name(),text(rule.item()),text(rule.fixed()),rule.conflict().name(),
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
            var source=row.choice("source",Source.class);
            if (source!=Source.FIXED) empty(row,"fixed");
            if (source!=Source.ITEM) empty(row,"item");
            var operation=row.choice("operation",Action.class);
            var target=row.choice("target",Target.class);
            var selector=row.required("selector");
            var conflict=row.choice("conflict",Conflict.class);
            var fixed=source==Source.FIXED?row.required("fixed"):null;
            if (source==Source.ITEM) row.required("item");
            if (operation==Action.RENAME) row.required("rename");
            else empty(row,"rename");
            try {
                rules.add(new Rule(target,selector,operation,optional(row,"rename"),source,
                        optional(row,"item"),fixed,conflict,when));
            } catch (IllegalArgumentException invalid) {
                // 파서의 원문이나 인증 문자열은 오류 엑셀에 복제하지 않는다.
                if (source==Source.FIXED) throw row.error("fixed","일반 업무값과 대상 위치를 확인하세요. 인증 정보는 사용할 수 없습니다.");
                throw row.error("operation","대상·전달 동작·값 출처 조합과 보호 항목을 확인하세요.");
            }
        }
        return new AssignmentDocument(parent.required("name"),parent.flag("enabled"),parent.choice("direction",Direction.class),
                optional(parent,"description"),parent.choice("base",Base.class),rules);
    }
}
