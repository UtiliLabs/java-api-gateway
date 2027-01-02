package io.utililabs.jag.traffic.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.traffic.TrafficDocument;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 목록과 보고서의 검색 조건 및 객체 권한을 공유한다. 구성 한도를 실제 관측 TPS로 표시하지 않는다. */
public final class TrafficQuery implements ListReport<TrafficQuery.Row> {
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final String SCOPE="h.document->>'scope'";
    private static final String SECOND=number("rollingSecond");
    private static final String CONCURRENCY=number("concurrency");
    private static final String QUEUE=number("queue");
    private static final String OVERFLOW="h.document#>>'{limits,overflow}'";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.id("objectId","o.object_id"),ListField.exact("policyCode","o.object_code"),
            ListField.text("code","o.object_code"),ListField.text("name","h.document->>'name'"),
            ListField.text("scope","concat_ws(' · ',"+SCOPE+",h.document->>'target')"),ListField.text("target","h.document->>'target'"),
            ListField.text("group","h.document->>'group'"),ListField.number("tps",SECOND),
            ListField.exact("overflow",OVERFLOW),ListField.number("concurrency",CONCURRENCY),
            ListField.number("queue",QUEUE),ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));
    private final JdbcClient db;
    private final ManagementGuard guard;

    /** 설정 후보 조회에만 관리 DB를 사용한다. */
    public TrafficQuery(JdbcClient db,ManagementGuard guard) { this.db=db; this.guard=guard; }
    private static String number(String key) { return "CAST(h.document#>>'{limits,"+key+"}' AS integer)"; }

    /** 미지정 상한과 0건을 구분한다. */
    public record Row(UUID objectId,String code,String name,String scope,String target,String group,Integer tps,
                      String overflow,int concurrency,Integer queue,String enabled,String state,long revision,
                      int rate,int periodMs,int burst,int cost,Integer rollingMinute,Long daily,Long monthly,String zone,Integer waitMs) {}

    /** 권한이 있는 정책과 그룹만 반환한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess access,Map<String,List<String>> params,Integer limit) {
        var query=access.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type IN ('TRAFFIC','CAPACITY_GROUP')","env",actor.environment());
        return query.<Row>pageOrExport(db,"o.object_id,o.object_code,h.document->>'name',"+SCOPE+
                ",h.document->>'target',h.document->>'group',"+SECOND+","+OVERFLOW+","+CONCURRENCY+","+QUEUE+
                ","+ENABLED+","+STATE+",h.revision,"+number("rate")+","+number("periodMs")+","+number("burst")+
                ","+number("cost")+","+number("rollingMinute")+",CAST(h.document#>>'{limits,daily}' AS bigint),"+
                "CAST(h.document#>>'{limits,monthly}' AS bigint),h.document#>>'{limits,zone}',"+number("waitMs"),
                ConfigurationRows.SOURCE,(r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),
                r.getString(4),r.getString(5),r.getString(6),r.getObject(7,Integer.class),r.getString(8),
                r.getInt(9),r.getObject(10,Integer.class),r.getString(11),r.getString(12),r.getLong(13),
                r.getInt(14),r.getInt(15),r.getInt(16),r.getInt(17),r.getObject(18,Integer.class),
                r.getObject(19,Long.class),r.getObject(20,Long.class),r.getString(21),r.getObject(22,Integer.class)),limit);
    }

    @Override public String menu() { return TrafficDocument.POLICY.menu(); }
    @Override public String title() { return "호출량·부하 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("정책 ID",25,r->r.code()),column("정책 이름",32,r->r.name()),
                column("적용 범위",22,r->label.apply("TRAFFIC_SCOPE",r.scope())),column("대상 ID",26,r->r.target()),
                column("공유 그룹 ID",26,r->r.group()),column("최근 1초 상한(건)",24,r->r.tps()),
                column("최근 60초 상한(건)",24,r->r.rollingMinute()),column("기간당 허용 단위",24,r->r.rate()),
                column("기간(ms)",16,r->r.periodMs()),column("순간 허용 단위",21,r->r.burst()),column("요청 비용",16,r->r.cost()),
                column("일 할당량",24,r->Objects.toString(r.daily(),"")),column("월 할당량",24,r->Objects.toString(r.monthly(),"")),
                column("기준 시간대",24,r->r.zone()),column("최대 동시 처리",21,r->r.concurrency()),
                column("초과 처리",18,r->label.apply("OVERFLOW_ACTION",r.overflow())),column("대기열 상한(건)",22,r->r.queue()),
                column("대기 제한(ms)",21,r->r.waitMs()),column("사용 여부",15,r->label.apply("USE_YN",r.enabled())),
                column("적용 상태",18,r->label.apply("APPLY_STATE",r.state())),column("변경 번호",16,r->r.revision()));
    }
}
