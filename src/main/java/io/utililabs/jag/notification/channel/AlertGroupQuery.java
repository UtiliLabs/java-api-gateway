package io.utililabs.jag.notification.channel;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.ExcelTable;
import io.utililabs.jag.shared.excel.ListReport;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 그룹 목록과 보고서는 수신자 수와 전달 유형만 반환하고 주소·보호 값은 조회하지 않는다. */
public final class AlertGroupQuery implements ListReport<AlertGroupQuery.Row> {
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    // 부모의 운영 버전만 비교하면 주소 교체를 놓친다. 복구 직전 이력 제외 규칙도 상세 조회와 공유한다.
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+"""
             AND NOT EXISTS (
               SELECT 1 FROM jsonb_array_elements_text(h.document->'channels') c(code)
               LEFT JOIN LATERAL (
                 SELECT h.version_id IS NOT DISTINCT FROM o.current_version_id AS applied
                   FROM
            """+ConfigurationRows.SOURCE+"""
                  WHERE o.environment=:env AND o.object_type='ALERT_CHANNEL'
                    AND o.state<>'RETIRED' AND o.object_code=c.code
               ) child ON true WHERE child.applied IS NOT TRUE
             ) THEN 'APPLIED' ELSE 'CANDIDATE' END
            """;
    private static final String MEMBERS="jsonb_array_length(h.document->'members')";
    private static final String CHANNELS="""
            (SELECT string_agg(DISTINCT t.name,',' ORDER BY t.name)
               FROM (
                 SELECT v.document->>'transport' AS name
                   FROM jsonb_array_elements_text(h.document->'channels') c(code)
                   JOIN config_object ch ON ch.environment=o.environment AND ch.object_type='ALERT_CHANNEL'
                     AND ch.object_code=c.code AND ch.state<>'RETIRED'
                   JOIN LATERAL (SELECT document FROM config_version WHERE object_id=ch.object_id
                                     ORDER BY revision DESC LIMIT 1) v ON true
                 UNION ALL SELECT 'UI' WHERE jsonb_array_length(h.document->'members')>0
               ) t)
            """;
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",ListField.id("objectId","o.object_id"),
            ListField.exact("groupCode","o.object_code"),ListField.text("code","o.object_code"),
            ListField.text("name","h.document->>'name'"),ListField.text("owner","h.document->>'owner'"),
            ListField.number("members",MEMBERS),ListField.text("channels",CHANNELS),
            ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));
    private final JdbcClient db;
    private final ManagementGuard guard;

    /** 검색 조건을 적용한 모든 행에 동일한 조회 권한을 사용한다. */
    public AlertGroupQuery(JdbcClient db,ManagementGuard guard) { this.db=db;this.guard=guard; }

    /** 로그인 ID는 권한 확인 후 상세에서만 제공한다. */
    public record Row(UUID objectId,String code,String name,String owner,int members,List<String> channels,
                      String enabled,String state) {}

    /** 목록과 엑셀의 건수를 같은 쿼리에서 결정한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    private PageResult<Row> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> params,Integer max) {
        var query=scope.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type='ALERT_CHANNEL'"+
                        " AND h.document->>'kind'='GROUP'","env",actor.environment());
        var visible=actor.scope(menu()+":view");
        if (!visible.all() || !visible.exceptions().isEmpty()) {
            var hidden="NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(h.document->'channels') c(code) "+
                    "JOIN config_object ch ON ch.environment=o.environment AND ch.object_type='ALERT_CHANNEL' "+
                    "AND ch.object_code=c.code WHERE "+(visible.all()?"":"NOT ")+"(ch.object_id=ANY(:channelsAllowed)))";
            query.and(hidden,"channelsAllowed",visible.exceptions().toArray(UUID[]::new));
        }
        return query.<Row>pageOrExport(db,"o.object_id,o.object_code,h.document->>'name',h.document->>'owner',"+
                MEMBERS+","+CHANNELS+","+ENABLED+","+STATE,ConfigurationRows.SOURCE,
                (r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),r.getInt(5),
                        channelList(r.getString(6)),r.getString(7),r.getString(8)),max);
    }

    private static List<String> channelList(String text) { return text==null?List.of():List.of(text.split(",")); }

    @Override public String menu() { return AlertDestination.TYPE.menu(); }
    @Override public String reportId() { return "notification-recipients"; }
    @Override public String title() { return "알림 수신 대상"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("그룹 ID",25,row->row.code()),column("그룹 이름",32,row->row.name()),
                column("담당 부서",28,row->row.owner()),column("수신자",16,row->row.members()),
                column("전달 채널",36,row->String.join(" · ",row.channels().stream().map(code->label.apply("ALERT_CHANNEL",code)).toList())),
                column("사용 여부",15,row->label.apply("USE_YN",row.enabled())),
                column("적용 상태",18,row->label.apply("APPLY_STATE",row.state())));
    }
}
