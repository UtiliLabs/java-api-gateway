package io.utililabs.jag.oauth.internal.client;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 승인 전 기본 정보와 현재 긴급 차단을 분리한다. 검색·양식·보고서는 같은 객체 범위로 집계한다. */
public final class ClientQuery implements ListReport<ClientQuery.Row> {
    private static final String SOURCE=ConfigurationRows.SOURCE+" LEFT JOIN oauth_client c ON c.object_id=o.object_id";
    private static final String SYSTEM="h.document#>>'{registration,system}'";
    private static final String CHANNEL="h.document#>>'{registration,channel}'";
    private static final String NETWORKS="(SELECT string_agg(ip,', ' ORDER BY seq) FROM "
            +"jsonb_array_elements_text(h.document#>'{registration,networks}') WITH ORDINALITY AS src(ip,seq))";
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String BLOCK="CASE c.state WHEN 'BLOCKED' THEN 'BLOCKED' ELSE 'OPEN' END";
    private static final String APPLIED="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.text("code","o.object_code"),ListField.text("name","h.document->>'name'"),
            ListField.exact("system",SYSTEM),ListField.exact("channel",CHANNEL),ListField.text("ip",NETWORKS),
            ListField.exact("enabled",ENABLED),ListField.exact("block",BLOCK),ListField.exact("state",APPLIED));
    private final ManagementGuard guard;
    private final JdbcClient db;

    /** 공통 관리 트랜잭션에서 인증과 조회 권한을 확인한다. */
    public ClientQuery(ManagementGuard guard,JdbcClient db) { this.guard=guard; this.db=db; }

    /** IP는 허용망 목록이며 실제 접속 기록이나 발급 자격 증명을 표시하지 않는다. */
    public record Row(String code,String name,String system,String channel,String ip,String enabled,
                      String block,String state,long revision,String type,String method,String grants) {}

    /** 기본 설정 관리에서 인증서 전용 호출자의 권한을 변경하지 않는다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped("clients:view",actor->select(actor,actor.scope("clients:view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> params,Integer limit) {
        var query=scope.filterConfiguration(FIELDS.read(params)).and(
                "o.environment=:env AND o.object_type='CLIENT' AND o.state<>'RETIRED'"
                        +" AND jsonb_typeof(h.document->'registration')='object'","env",actor.environment());
        return query.<Row>pageOrExport(db,"o.object_code,h.document->>'name',"+SYSTEM+","+CHANNEL+","+NETWORKS
                +","+ENABLED+","+BLOCK+","+APPLIED+",h.revision,h.document#>>'{registration,type}',"
                +"h.document#>>'{registration,method}',(SELECT string_agg(g,', ' ORDER BY g) FROM "
                +"jsonb_array_elements_text(h.document#>'{registration,grants}') AS grants(g))",SOURCE,
                (r,_)->new Row(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),
                        r.getString(6),r.getString(7),r.getString(8),r.getLong(9),r.getString(10),r.getString(11),r.getString(12)),limit);
    }

    @Override public String menu() { return "clients"; }
    @Override public String title() { return "Client 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("Client ID",28,r->r.code()),column("Client 이름",32,r->r.name()),
                column("시스템",20,r->r.system()),column("채널",18,r->r.channel()),column("IP",50,r->r.ip()),
                column("사용 여부",15,r->label.apply("USE_YN",r.enabled())),
                column("긴급 차단",16,r->label.apply("CLIENT_BLOCK",r.block())),
                column("적용 상태",18,r->label.apply("APPLY_STATE",r.state())),column("변경 번호",16,r->r.revision()),
                column("Client 유형",28,r->label.apply("CLIENT_TYPE",r.type())),
                column("인증 방식",28,r->label.apply("CLIENT_AUTH_METHOD",r.method())),column("허용 Grant",54,r->r.grants()));
    }
}
