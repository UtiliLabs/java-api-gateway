package io.utililabs.jag.policy.communication.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.policy.communication.CommunicationPolicy;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 서로 다른 통신 정책을 같은 권한 범위에서 조회한다. 요약에 인증 프로필과 주소를 노출하지 않는다. */
public final class CommunicationQuery implements ListReport<CommunicationQuery.Row> {
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final String SUMMARY="""
            CASE o.object_type
              WHEN 'TIMEOUT' THEN concat('연결 ',h.document->>'connectMs','ms · 전체 ',h.document->>'overallMs','ms')
              WHEN 'HEALTH' THEN CASE WHEN h.document->>'mode'='NONE' THEN '점검 미사용'
                   ELSE concat(h.document->>'mode',' · 주기 ',h.document->>'intervalMs','ms · 연속 실패 ',h.document->>'failures','회') END
              WHEN 'CB' THEN concat('실패 ',h.document->>'failurePercent','% · 느린 호출 ',h.document->>'slowPercent',
                   '% · 차단 ',h.document->>'openMs','ms')
              WHEN 'RETRY' THEN concat('최대 ',h.document->>'retries','회 · 기한 ',h.document->>'deadlineMs','ms')
              WHEN 'ASYNC' THEN concat('동시 ',h.document->>'concurrency','건 · 큐 ',h.document->>'maxJobs',
                   '건 · 작업 ',h.document->>'jobTtlMs','ms · 결과 보존 ',h.document->>'resultTtlMs','ms')
            END
            """;
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.id("objectId","o.object_id"),ListField.exact("policyCode","o.object_code"),
            ListField.text("code","o.object_code"),ListField.text("name","h.document->>'name'"),
            ListField.exact("kind","o.object_type"),ListField.text("summary",SUMMARY),
            ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));
    private final JdbcClient db;
    private final ManagementGuard guard;

    /** 관리 평면에서만 목록 SQL을 실행한다. */
    public CommunicationQuery(JdbcClient db,ManagementGuard guard) { this.db=db;this.guard=guard; }

    /** 유형과 업무 ID를 함께 전달한다. */
    public record Row(UUID objectId,String code,String name,String kind,String summary,String enabled,String state,long revision) {}

    /** 목록에 허용된 항목만 반환한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess access,Map<String,List<String>> params,Integer limit) {
        var query=access.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type IN ('TIMEOUT','HEALTH','CB','RETRY','ASYNC')",
                        "env",actor.environment());
        return query.<Row>pageOrExport(db,"o.object_id,o.object_code,h.document->>'name',o.object_type,"+
                SUMMARY+","+ENABLED+","+STATE+",h.revision",ConfigurationRows.SOURCE,
                (r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),
                        r.getString(5),r.getString(6),r.getString(7),r.getLong(8)),limit);
    }

    @Override public String menu() { return CommunicationPolicy.Kind.TIMEOUT.type().menu(); }
    @Override public String title() { return "통신·비동기 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("정책 ID",26,r->r.code()),column("정책 이름",32,r->r.name()),
                column("유형",20,r->label.apply("COMM_POLICY_TYPE",r.kind())),column("주요 설정",75,r->r.summary()),
                column("사용 여부",15,r->label.apply("USE_YN",r.enabled())),
                column("적용 상태",18,r->label.apply("APPLY_STATE",r.state())),column("변경 번호",16,r->r.revision()));
    }
}
