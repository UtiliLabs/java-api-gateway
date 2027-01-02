package io.utililabs.jag.oauth.internal.policy;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 공개 가능한 정책 메타데이터만 조회한다. 상세·목록·보고서의 객체 범위는 모두 검색 전에 제한한다. */
public final class PolicyQuery implements ListReport<PolicyQuery.Row> {
    private final ManagementGuard guard;
    private final JdbcClient db;
    private static final String TYPE="CASE o.object_type WHEN 'AUTH_SERVER' THEN 'AUTH_SERVER' ELSE 'TOKEN' END";
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.exact("code","o.object_code"),ListField.text("name","h.document->>'name'"),
            ListField.exact("type",TYPE),ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));

    /** 권한을 재검사하는 동일 관리 트랜잭션에서 실행한다. */
    public PolicyQuery(ManagementGuard guard,JdbcClient db) { this.guard=guard; this.db=db; }

    /** 서버의 issuer와 정책의 발급 조건은 해당 유형에서만 표시한다. */
    public record Row(String code,String name,String type,String enabled,String state,long revision,
                      String issuer,String format,Integer seconds,Integer skew,String algorithm,String audiences) {}

    /** 현재 사용자가 볼 수 있는 정책만 반환한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> params,Integer limit) {
        return select(actor,scope,params,limit,false);
    }

    /** 보호 설정은 편집 양식의 행 수를 계산하기 전에 제외한다. 보고서와 목록에는 그대로 표시한다. */
    PageResult<Row> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> params,Integer limit,boolean editable) {
        var query=scope.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type IN ('AUTH_SERVER','ACCESS_POLICY')",
                        "env",actor.environment());
        if (editable) query.and("(o.object_type='ACCESS_POLICY' OR h.document#>'{server,grants}' = jsonb_build_array('CLIENT_CREDENTIALS'::text))");
        return query.<Row>pageOrExport(db,"o.object_code,h.document->>'name',"+TYPE+","+ENABLED+","+STATE+"""
                        ,h.revision,h.document#>>'{server,issuer}',h.document#>>'{access,format}',
                        CAST(h.document#>>'{access,seconds}' AS integer),CAST(h.document#>>'{access,skew}' AS integer),
                        h.document#>>'{access,algorithm}',
                        (SELECT string_agg(value,', ' ORDER BY idx)
                           FROM jsonb_array_elements_text(h.document#>'{access,audiences}') WITH ORDINALITY a(value,idx))
                        """,ConfigurationRows.SOURCE,(r,_)->new Row(r.getString(1),r.getString(2),r.getString(3),
                        r.getString(4),r.getString(5),r.getLong(6),r.getString(7),r.getString(8),r.getObject(9,Integer.class),
                        r.getObject(10,Integer.class),r.getString(11),r.getString(12)),limit);
    }

    @Override public String menu() { return "auth-policies"; }
    @Override public String title() { return "인증 정책 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("정책 ID",25,row -> row.code()),column("정책 이름",36,row -> row.name()),
                column("유형",22,r->label.apply("AUTH_POLICY_TYPE",r.type())),column("발급자",52,row -> row.issuer()),
                column("토큰 형식",16,row -> row.format()),column("서명 알고리즘",18,row -> row.algorithm()),
                column("Access 유효 시간(초)",24,row -> row.seconds()),column("시계 오차(초)",18,row -> row.skew()),
                column("Audience 코드",40,row -> row.audiences()),column("사용 여부",15,r->label.apply("USE_YN",r.enabled())),
                column("적용 상태",18,r->label.apply("APPLY_STATE",r.state())),column("변경 번호",16,row -> row.revision()));
    }
}
