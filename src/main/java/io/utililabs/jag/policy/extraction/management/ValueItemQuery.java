package io.utililabs.jag.policy.extraction.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 목록·보고서·편집 양식 모두 조회 가능한 객체를 먼저 제한한다. 추출 예시나 원문은 읽지 않는다. */
public final class ValueItemQuery implements ListReport<ValueItemQuery.Row> {
    private final ManagementGuard guard;
    private final JdbcClient db;
    private static final String COUNT="jsonb_array_length(h.document->'selectors')";
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.id("objectId","o.object_id"),ListField.exact("itemCode","o.object_code"),
            ListField.text("code","o.object_code"),
            ListField.text("name","h.document->>'name'"),ListField.exact("direction","h.document->>'direction'"),
            ListField.number("locations",COUNT),ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));

    /** 관리 요청의 조회 트랜잭션 안에서 권한과 자료를 함께 읽는다. */
    public ValueItemQuery(ManagementGuard guard,JdbcClient db) { this.guard=guard; this.db=db; }

    /** 항목 ID와 내부 객체 키를 구분하고 미적용 변경을 운영 중으로 표시하지 않는다. */
    public record Row(UUID objectId,String code,String name,String direction,int locations,String enabled,
                      String state,long revision) {}

    /** 화면의 검색 조건과 페이지 정책을 적용한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess access,Map<String,List<String>> params,Integer limit) {
        var query=access.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type='VALUE_ITEM'","env",actor.environment());
        return query.<Row>pageOrExport(db,"o.object_id,o.object_code,h.document->>'name',h.document->>'direction',"
                +COUNT+","+ENABLED+","+STATE+",h.revision",ConfigurationRows.SOURCE,
                (r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),
                        r.getInt(5),r.getString(6),r.getString(7),r.getLong(8)),limit);
    }

    @Override public String menu() { return ValueItemDocument.TYPE.menu(); }
    @Override public String title() { return "값 추출 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("항목 ID",28,row->row.code()),column("항목 이름",35,row->row.name()),
                column("방향",14,r->label.apply("VALUE_DIRECTION",r.direction())),column("추출 위치 수",16,row->row.locations()),
                column("사용 여부",15,r->label.apply("USE_YN",r.enabled())),
                column("적용 상태",18,r->label.apply("APPLY_STATE",r.state())),column("변경 번호",16,row->row.revision()));
    }
}
