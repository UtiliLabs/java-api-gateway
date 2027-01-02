package io.utililabs.jag.adapter.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.shared.excel.ListReport;
import io.utililabs.jag.shared.excel.ExcelTable;
import static io.utililabs.jag.shared.excel.ListReport.column;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 설정 목록에는 서버 주소를 보내지 않는다. 수신 선택지는 현재 업무 노드가 보고한 교집합만 사용한다. */
public final class AdapterManagementQuery implements ListReport<AdapterManagementQuery.Row> {
    private final ManagementGuard guard;
    private final JdbcClient db;
    private static final String FROM = """
            config_object o JOIN LATERAL (
            """ + ConfigurationRows.LATEST + """
                ) v ON true
            LEFT JOIN config_version live ON live.version_id=o.current_version_id
            CROSS JOIN LATERAL (
                SELECT count(*) FILTER (WHERE c->>'function'='SERVER') servers,
                       count(*) FILTER (WHERE c->>'function'='CLIENT') clients,
                       string_agg(c->>'key', ', ' ORDER BY idx) keys,
                       string_agg(concat_ws(' ',c->>'key',c->>'name',c->>'host',
                           (SELECT string_agg(ep->>'base',' ') FROM jsonb_array_elements(c->'endpoints') ep)), ' ') search_text
                  FROM jsonb_array_elements(v.document->'channels') WITH ORDINALITY ch(c,idx)
            ) summary
            """;
    // 실제 관측 결과가 있을 때만 정상으로 표시한다.
    private static final String HEALTH = """
            CASE WHEN live.version_id IS NULL OR jsonb_array_length(live.document->'channels')=0 THEN 'NONE'
                 WHEN live.document->>'enabled'='false' THEN 'DISABLED' ELSE 'UNOBSERVED' END
            """;
    private static final ListSchema LIST = new ListSchema("code","o.object_id",
            ListField.text("code","o.object_code"),ListField.text("name","v.document->>'name'"),
            ListField.external("function"),ListField.exact("health",HEALTH),ListField.text("keys","summary.search_text"));

    /** 관리 조회와 설정 변경이 같은 권한 원천을 쓴다. */
    public AdapterManagementQuery(ManagementGuard guard, JdbcClient db) {
        this.guard = guard;
        this.db = db;
    }

    /** 목록 응답에는 연결 주소·인증 자료가 없다. */
    public record Row(String code,String name,int servers,int clients,String keys,String health) {}

    /** 기능별 개수와 검색 조건을 같은 통신 설정 배열에서 읽는다. */
    public PageResult<Row> list(Map<String,List<String>> parameters) {
        return guard.readScoped("adapters:view", actor -> select(actor,actor.scope("adapters:view"),parameters,null));
    }

    /** 이 목록을 소유하는 메뉴다. */
    @Override public String menu() { return "adapters"; }
    /** 목록과 같은 한글 제목을 사용한다. */
    @Override public String title() { return "Adapter 관리"; }
    /** 이 목록의 표시 열에는 내려받기 사유를 요구하지 않는다. */
    @Override public boolean reasonRequired() { return false; }

    /** 파일을 만들 때와 전달 직전에 조회 범위를 다시 판정한다. */
    @Override public void authorize(ManagementActor actor) {
        io.utililabs.jag.shared.ObjectActions.download(actor,menu(),false,false);
    }

    private static String channels(int servers, int clients) {
        if (servers==0 && clients==0) return "설정 없음";
        return (servers>0 ? "Server "+servers : "")+(servers>0 && clients>0 ? " · " : "")+(clients>0 ? "Client "+clients : "");
    }

    /** 승인된 표시 열만 파일로 보낸다. */
    @Override public List<ExcelTable.Column<Row>> columns(java.util.function.BiFunction<String,String,String> label) {
        return List.of(
                column("Adapter ID",26,row -> row.code()),
                column("Adapter 이름",32,row -> row.name()),
                column("통신 설정",30,r -> channels(r.servers(), r.clients())),
                column("운영 상태",20,r -> label.apply("CHANNEL_STATE",r.health())),
                column("통신 설정 ID",70,row -> row.keys()));
    }

    /** 행 권한은 검색과 상한보다 먼저 적용한다. */
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> request,int maximum) {
        return select(actor,io.utililabs.jag.shared.ObjectActions.download(actor,menu(),false,false).view(),request,maximum).items();
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> parameters,
                                   Integer maximum) {
        var query = scope.filterConfiguration(LIST.read(parameters))
                .and("o.environment=:env AND o.object_type='ADAPTER' AND o.state<>'RETIRED'","env",actor.environment());
        query.value("function").ifPresent(function -> query.and(switch (function) {
            case "SERVER" -> "summary.servers>0";
            case "CLIENT" -> "summary.clients>0";
            default -> throw SafeFailure.invalid("function","지원하는 통신 기능을 선택하세요.");
        }));
        return query.<Row>pageOrExport(db,"o.object_code,v.document->>'name',summary.servers,summary.clients,summary.keys," + HEALTH,
                FROM,(r,_) -> new Row(r.getString(1),r.getString(2),r.getInt(3),r.getInt(4),r.getString(5),r.getString(6)),maximum);
    }

    /** 업무 HTTPS 수신 설정에 필요한 값이다. 관리 접속 정보는 포함하지 않는다. */
    public record Connector(String host,int port,String scheme,String clientCertificate) {}

    /** 여러 노드에 동시에 배포할 수 있는 수신 주소만 선택지로 제공한다. */
    public List<Connector> connectors() {
        return guard.readScoped("adapters:edit",actor -> connectors(actor.environment()));
    }

    List<Connector> connectors(String environment) {
        return db.sql("""
                WITH nodes AS (
                    SELECT node_id,business_connectors FROM node_instance
                     WHERE environment=:env AND lease_until>CURRENT_TIMESTAMP AND applied_generation IS NOT NULL
                       AND boot_id IS NOT NULL AND service_port IS NOT NULL)
                SELECT c->>'host',CAST(c->>'port' AS integer),c->>'scheme',c->>'clientCertificate'
                  FROM nodes CROSS JOIN LATERAL jsonb_array_elements(business_connectors) c
                 WHERE c->>'scheme'='HTTPS' AND c->>'clientCertificate' IN ('OPTIONAL','REQUIRED')
                 GROUP BY 1,2,3,4 HAVING count(DISTINCT node_id)=(SELECT count(*) FROM nodes) ORDER BY 1,2
                """).param("env",environment).query((r,_) ->
                new Connector(r.getString(1),r.getInt(2),r.getString(3),r.getString(4))).list();
    }
}
