package io.utililabs.jag.notification.rule.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.notification.rule.AlertRule;
import io.utililabs.jag.shared.*;
import java.util.*;
import io.utililabs.jag.shared.excel.ExcelTable;
import io.utililabs.jag.shared.excel.ListReport;
import java.util.function.BiFunction;
import static io.utililabs.jag.shared.excel.ListReport.column;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 목록·편집 파일에서 수신 그룹과 감시 대상 권한까지 집계 전에 적용한다. */
public final class AlertRuleQuery implements ListReport<AlertRuleQuery.Row> {
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.id("objectId","o.object_id"),ListField.exact("ruleCode","o.object_code"),ListField.text("code","o.object_code"),
            ListField.text("name","h.document->>'name'"),ListField.exact("event","h.document->>'event'"),
            ListField.text("group","h.document->>'group'"),ListField.exact("scope","h.document->>'scope'"),
            ListField.text("target","h.document->>'target'"),ListField.text("channel","h.document->>'channel'"),
            ListField.exact("severity","h.document->>'severity'"),ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));

    private final JdbcClient db;
    private final ManagementGuard guard;

    /** 조회용 DB 연결만 필요하며 알림 발송기에 접근하지 않는다. */
    public AlertRuleQuery(JdbcClient db,ManagementGuard guard) { this.db=db;this.guard=guard; }

    /** 전달 주소와 인증정보는 조회 대상에서 제외한다. */
    public record Row(UUID objectId,String code,String name,String event,String group,String scope,String target,
                      String channel,String severity,String enabled,String state,long revision) {}

    /** 관리자의 현재 객체 범위로 조회한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(AlertRule.TYPE.menu()+":view",
                actor->select(actor,actor.scope(AlertRule.TYPE.menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess access,Map<String,List<String>> params,Integer limit) {
        var query=access.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type='ALERT_RULE'","env",actor.environment());
        restrict(query,actor.scope("notifications:view"),"groupIds","","ALERT_CHANNEL","group");
        restrict(query,actor.scope("apis:view"),"tradeIds","h.document->>'scope'<>'API' OR ","TRADE","target");
        restrict(query,actor.scope("adapters:view"),"adapterIds","h.document->>'scope'<>'CHANNEL' OR ","ADAPTER","target");
        return query.<Row>pageOrExport(db,"o.object_id,o.object_code,h.document->>'name',h.document->>'event',"+
                "h.document->>'group',h.document->>'scope',h.document->>'target',h.document->>'channel',"+
                "h.document->>'severity',"+ENABLED+","+STATE+",h.revision",ConfigurationRows.SOURCE,
                (r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),r.getString(5),
                        r.getString(6),r.getString(7),r.getString(8),r.getString(9),r.getString(10),r.getString(11),r.getLong(12)),limit);
    }

    @Override public String menu() { return AlertRule.TYPE.menu(); }
    @Override public String title() { return "알림 발송 규칙"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> filters,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),filters,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("규칙 ID",25,row->row.code()),column("규칙 이름",32,row->row.name()),
                column("이벤트",28,row->label.apply("ALERT_EVENT",row.event())),
                column("수신 그룹",25,row->row.group()),column("사용 여부",15,row->label.apply("USE_YN",row.enabled())),
                column("적용 상태",18,row->label.apply("APPLY_STATE",row.state())),
                column("대상 유형",19,row->label.apply("ALERT_SCOPE",row.scope())),
                column("대상 ID",26,row->row.target()),column("통신 설정",24,row->row.channel()),
                column("심각도",18,row->label.apply("ALERT_SEVERITY",row.severity())));
    }

    // SQL 구조는 위의 세 참조 정의로 고정한다. 권한 목록은 바인딩한다.
    private static void restrict(ListQuery query,ObjectAccess access,String key,String skip,String kind,String field) {
        String prefix="("+skip+"EXISTS (SELECT 1 FROM config_object ref WHERE ref.environment=o.environment "+
                "AND ref.state<>'RETIRED' AND ref.object_type='"+kind+"' AND ref.object_code=h.document->>'"+field+"'";
        if (access.exceptions().isEmpty()) query.and(prefix+(access.all()?"":" AND false")+"))");
        else query.and(prefix+" AND "+(access.all()?"NOT ":"")+"(ref.object_id=ANY(:"+key+"))))",
                key,access.exceptions().toArray(UUID[]::new));
    }
}
