package io.utililabs.jag.oauth.internal.scope;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 발급 서버와 Scope의 조회 범위를 먼저 교차한 뒤 페이지와 보고서의 건수를 계산한다. */
public final class ScopeQuery implements ListReport<ScopeQuery.Row> {
    private final ManagementGuard guard;
    private final JdbcClient db;
    private static final String SERVER="h.document->>'server'";
    private static final String ID="h.document->>'scope'";
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final ListSchema FIELDS=new ListSchema("server",ID+",o.object_id",
            ListField.id("objectId","o.object_id"),ListField.number("trades","jsonb_array_length(h.document->'trades')"),
            ListField.exact("server",SERVER),ListField.exact("code",ID),ListField.text("name","h.document->>'name'"),
            ListField.text("description","h.document->>'description'"),ListField.exact("enabled",ENABLED),
            ListField.exact("state",STATE));

    /** 공통 관리 트랜잭션에서 권한과 목록을 함께 읽는다. */
    public ScopeQuery(ManagementGuard guard,JdbcClient db) { this.guard=guard; this.db=db; }

    /** 상세 이동에는 내부 ID를 사용하고 화면에는 두 업무 코드를 구분해 보여 준다. */
    public record Row(UUID objectId,String server,String code,String name,String description,int trades,
                      String enabled,String state,long revision,UUID serverId) {}

    String code(ManagementActor actor,UUID id) {
        actor.requireObject("scopes:view",id);
        return db.sql("SELECT object_code FROM config_object WHERE object_id=:id AND object_type='SCOPE' AND environment=:env AND state<>'RETIRED'")
                .param("id",id).param("env",actor.environment()).query(String.class).optional().orElseThrow(SafeFailure::missing);
    }

    /** 검색 결과에 실제 토큰이나 Client 발급 관계를 포함하지 않는다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> params,Integer limit) {
        var servers=actor.scope("auth-policies:view");
        var query=scope.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type='SCOPE'","env",actor.environment());
        if (!servers.present()) query.and("false");
        else if (!servers.exceptions().isEmpty())
            query.and((servers.all()?"NOT ":"")+"(CAST(h.document->>'serverId' AS uuid)=ANY(:servers))",
                    "servers",servers.exceptions().toArray(UUID[]::new));
        return query.<Row>pageOrExport(db,"o.object_id,"+SERVER+","+ID+",h.document->>'name',h.document->>'description',"
                +"jsonb_array_length(h.document->'trades'),"+ENABLED+","+STATE+",h.revision,h.document->>'serverId'",
                ConfigurationRows.SOURCE,(r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),
                r.getString(4),r.getString(5),r.getInt(6),r.getString(7),r.getString(8),r.getLong(9),
                UUID.fromString(r.getString(10))),limit);
    }

    @Override public String menu() { return "scopes"; }
    @Override public String title() { return "Scope 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("인증 서버",25,row -> row.server()),column("Scope ID",30,row -> row.code()),
                column("Scope 이름",35,row -> row.name()),column("설명",60,row -> row.description()),column("사용 거래 수",16,row -> row.trades()),
                column("사용 여부",15,r->label.apply("USE_YN",r.enabled())),
                column("적용 상태",18,r->label.apply("APPLY_STATE",r.state())),column("변경 번호",16,row -> row.revision()));
    }
}
