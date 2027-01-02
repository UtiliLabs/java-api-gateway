package io.utililabs.jag.policy.response.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.policy.response.ResponseSetting;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 한 설정은 한 행이다. 매핑이 여러 개면 같은 순서로 코드와 문구를 표시하며 검색은 개별 원본과 최종 코드를 대상으로 한다. */
public final class ResponseQuery implements ListReport<ResponseQuery.Row> {
    private final ManagementGuard guard;
    private final JdbcClient db;
    private static final String ENABLED="CASE h.document->>'enabled' WHEN 'true' THEN 'Y' ELSE 'N' END";
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPLIED' ELSE 'CANDIDATE' END";
    private static final String SOURCE=ConfigurationRows.SOURCE+"""
             LEFT JOIN LATERAL (
               SELECT string_agg(row_value->>'original',', ' ORDER BY seq) AS originals,
                      string_agg(row_value->>'status',', ' ORDER BY seq) AS statuses,
                      string_agg(row_value->>'message',' / ' ORDER BY seq) AS labels
                 FROM jsonb_array_elements(h.document->'mappings') WITH ORDINALITY AS x(row_value,seq)
             ) mapped ON true
            """;
    private static final String ORIGINAL="COALESCE(mapped.originals,h.document->>'internal')";
    private static final String STATUS="COALESCE(mapped.statuses,h.document->>'status')";
    private static final String MESSAGE="COALESCE(mapped.labels,h.document->>'template')";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.id("objectId","o.object_id"),ListField.exact("policyCode","o.object_code"),
            ListField.text("code","o.object_code"),ListField.text("name","h.document->>'name'"),
            ListField.exact("kind","h.document->>'kind'"),ListField.external("original"),ListField.external("status"),
            ListField.text("message",MESSAGE),ListField.exact("enabled",ENABLED),ListField.exact("state",STATE));

    /** 메타데이터 조회와 보고서에서 같은 권한 경계를 사용한다. */
    public ResponseQuery(ManagementGuard guard,JdbcClient db) { this.guard=guard; this.db=db; }

    /** 설정 종류는 업무 ID와 독립적으로 보존한다. */
    public record Row(UUID objectId,String code,String name,String kind,String original,String status,String message,
                      String enabled,String state,long revision) {}

    /** 메시지·정책 모두 권한 범위 안에서만 조회한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(menu()+":view",actor->select(actor,actor.scope(menu()+":view"),params,null));
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess access,Map<String,List<String>> params,Integer limit) {
        var query=access.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type IN ('RESPONSE','MESSAGE')","env",actor.environment());
        var original=query.value("original");
        var status=query.value("status");
        if (original.isPresent() || status.isPresent()) {
            // 두 조건이 각각 다른 매핑 행에 일치하는 경우를 제외한다.
            query.and("""
                    ((o.object_type='MESSAGE' AND h.document->>'internal' LIKE :origin AND h.document->>'status' LIKE :result)
                      OR EXISTS (SELECT 1 FROM jsonb_array_elements(h.document->'mappings') x
                                  WHERE x->>'original' LIKE :origin AND x->>'status' LIKE :result))
                    ""","origin",ListQuery.escape(original.orElse(""))+"%")
                    .bind("result",ListQuery.escape(status.orElse(""))+"%");
        }
        return query.<Row>pageOrExport(db,"o.object_id,o.object_code,h.document->>'name',h.document->>'kind',"
                +ORIGINAL+","+STATUS+","+MESSAGE+","+ENABLED+","+STATE+",h.revision",SOURCE,
                (r,_)->new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),
                        r.getString(5),r.getString(6),r.getString(7),r.getString(8),r.getString(9),r.getLong(10)),limit);
    }

    @Override public String menu() { return ResponseSetting.CODE.menu(); }
    @Override public String title() { return "응답 코드 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public void authorize(ManagementActor actor) { ObjectActions.download(actor,menu(),false,false); }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("정책 ID",26,row->row.code()),column("정책 이름",32,row->row.name()),
                column("정책 유형",22,row->label.apply("RESPONSE_POLICY_KIND",row.kind())),
                column("원본 코드",24,row->row.original()),column("최종 코드",22,row->row.status()),
                column("메시지",55,row->row.message()),column("사용 여부",15,row->label.apply("USE_YN",row.enabled())),
                column("적용 상태",18,row->label.apply("APPLY_STATE",row.state())),column("변경 번호",16,row->row.revision()));
    }
}
