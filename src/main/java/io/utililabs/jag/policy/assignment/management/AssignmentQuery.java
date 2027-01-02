package io.utililabs.jag.policy.assignment.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.policy.AssignmentDocument;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 목록·보고서·편집 양식 모두 조회 가능한 객체를 먼저 제한한다. 고정값·조건·본문은 읽지 않는다. */
public final class AssignmentQuery implements ListReport<AssignmentQuery.Row> {
    private final ManagementGuard guard;
    private final JdbcClient db;
    // 같은 대상에 여러 규칙이 있어도 화면에는 대상 이름을 하나씩만 표시한다.
    private static final String TARGETS="(SELECT string_agg(DISTINCT a->>'target',',' ORDER BY a->>'target') "
            +"FROM jsonb_array_elements(h.document->'rules') a)";
    private static final String COUNT="jsonb_array_length(h.document->'rules')";
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.id("objectId","o.object_id"),ListField.exact("ruleCode","o.object_code"),
            ListField.text("code","o.object_code"),
            ListField.text("name","h.document->>'name'"),ListField.exact("direction","h.document->>'direction'"),
            ListField.external("target"),ListField.number("conditions",COUNT),ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));

    /** 관리 요청의 조회 트랜잭션 안에서 권한과 자료를 함께 읽는다. */
    public AssignmentQuery(ManagementGuard guard,JdbcClient db) { this.guard=guard; this.db=db; }

    /** 정책 ID와 내부 객체 키를 구분하고 미적용 변경을 운영 중으로 표시하지 않는다. */
    public record Row(UUID objectId,String code,String name,String direction,int conditions,String enabled,
                      String state,long revision,String targets) {}

    /** 화면의 검색 조건과 페이지 정책을 적용한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess access,Map<String,List<String>> params,Integer limit) {
        var query=access.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type='FORWARD'","env",actor.environment());
        var target=query.value("target");
        if (target.isPresent()) query.and("EXISTS (SELECT 1 FROM jsonb_array_elements(h.document->'rules') a "
                +"WHERE a->>'target'=:destination)","destination",target.get());
        return query.<Row>pageOrExport(db,"o.object_id,o.object_code,h.document->>'name',h.document->>'direction',"
                +COUNT+","+ENABLED+","+STATE+",h.revision,"+TARGETS,ConfigurationRows.SOURCE,
                (r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),
                        r.getInt(5),r.getString(6),r.getString(7),r.getLong(8),r.getString(9)),limit);
    }

    @Override public String menu() { return AssignmentDocument.TYPE.menu(); }
    @Override public String title() { return "값 설정 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("정책 ID",28,row->row.code()),column("정책 이름",35,row->row.name()),
                column("방향",14,r->label.apply("VALUE_DIRECTION",r.direction())),column("규칙 수",16,row->row.conditions()),
                column("대상 위치",28,r->Arrays.stream(r.targets().split(",")).map(t->label.apply("ASSIGN_TARGET",t))
                        .collect(java.util.stream.Collectors.joining(", "))),column("사용 여부",15,r->label.apply("USE_YN",r.enabled())),
                column("적용 상태",18,r->label.apply("APPLY_STATE",r.state())),column("변경 번호",16,row->row.revision()));
    }
}
