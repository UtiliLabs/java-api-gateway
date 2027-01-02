package io.utililabs.jag.approval.request;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.configuration.ScopeReference;
import io.utililabs.jag.configuration.TradeWorkbookSource;
import io.utililabs.jag.shared.excel.ListReport;
import io.utililabs.jag.shared.excel.ExcelTable;
import static io.utililabs.jag.shared.excel.ListReport.column;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.ManagementActor;
import tools.jackson.databind.JsonNode;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListQuery;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import io.utililabs.jag.configuration.ActionApproval;
import tools.jackson.databind.json.JsonMapper;

/** 거래 등록의 최신 작성본과 실제 운영본을 따로 읽는다. 신청 이력과 달리 설정 하나당 한 행이다. */
public final class TradeCandidateQuery implements TradeWorkbookSource, ListReport<TradeCandidateQuery.Row> {
    private static final String FROM = """
            config_object o JOIN LATERAL (
            """ + ConfigurationRows.LATEST + """
                ) v ON true
            LEFT JOIN config_version live ON live.version_id=o.current_version_id
            """;
    private static final String FILTER = "o.object_type='TRADE' AND o.state<>'RETIRED' AND o.environment=:env";
    private static final String SRC = """
            (SELECT string_agg((s->>'adapter')||'-'||(s->>'channel'), ', ' ORDER BY n)
              FROM jsonb_array_elements(v.document->'sources') WITH ORDINALITY AS src(s,n))
            """;
    private static final String INBOUND = """
            (SELECT string_agg(method, ', ' ORDER BY method) FROM jsonb_array_elements_text(v.document->'methods') m(method))
                ||' '||(v.document->>'inboundPath')
            """;
    private static final String TARGET = "(v.document->'target'->>'adapter')||'-'||(v.document->'target'->>'channel')";
    private static final String PATH = "COALESCE(v.document->>'targetPath',v.document->>'inboundPath')";
    private static final String TIMEOUT = "CAST(v.document->>'timeoutMillis' AS integer)";
    private static final String USE = """
            CASE WHEN live.version_id IS NULL THEN 'NOT_APPLIED'
                 WHEN live.document->>'enabled'='true' THEN 'ON' ELSE 'OFF' END
            """;
    private static final String STAGE = """
            CASE WHEN v.version_id=live.version_id THEN 'NONE' WHEN v.state='SUBMITTED' THEN 'REQUESTED'
                 WHEN v.state='APPROVED' THEN 'APPROVED'
                 WHEN v.state='REJECTED' THEN 'REJECTED'
                 WHEN v.state='WITHDRAWN' OR (v.state='DRAFT' AND EXISTS (
                    SELECT 1 FROM approval_request withdrawn
                     WHERE withdrawn.target_version_id=v.version_id AND withdrawn.environment=o.environment
                       AND withdrawn.kind='CONFIG' AND withdrawn.status='WITHDRAWN'
                 )) THEN 'WITHDRAWN' ELSE 'SAVED' END
            """;
    private static final ListSchema SCHEMA = new ListSchema("code", "o.object_id",
            ListField.text("code","o.object_code"), ListField.text("name","v.document->>'name'"),
            ListField.text("source",SRC), ListField.text("endpoint",INBOUND), ListField.text("target",TARGET),
            ListField.text("path",PATH), ListField.number("timeout",TIMEOUT),
            ListField.exact("usage",USE), ListField.exact("stage",STAGE));
    private static final String COLUMNS = "o.object_code,v.document->>'name'," + SRC + "," + INBOUND + ","
            + TARGET + "," + PATH + "," + TIMEOUT + "," + USE + "," + STAGE;
    private final ManagementGuard guard;
    private final JdbcClient db;

    /** 거래 등록·편집 화면의 처리 경로다. 실제 제출 시 같은 정책을 다시 확인한다. */
    public ActionApproval approval() {
        return guard.readScoped("apis:view", actor -> ActionApproval.resolve(db, actor, "apis:edit", null));
    }

    private final ConfigurationAuthority authority;

    /** 관리 노드의 공통 조회 가드와 같은 트랜잭션을 사용한다. */
    public TradeCandidateQuery(ManagementGuard guard, JdbcClient db, ConfigurationAuthority authority) {
        this.guard = guard;
        this.db = db;
        this.authority = authority;
    }

    @Override public List<String> codes(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> filters,int limit) {
        return select(actor,scope,filters,limit).items().stream().map(row->row.code()).toList();
    }

    @Override public List<ScopeReference> scopes(ManagementActor actor) {
        return ScopeReference.available(authority.operating(actor),actor).toList();
    }

    /** 화면 검색은 서버 ID와 Scope ID를 함께 표시하며 권한 밖의 이름을 노출하지 않는다. */
    public List<ScopeReference> scopeOptions(String keyword) {
        if (keyword.length()>129) throw SafeFailure.invalid("keyword","인증 서버와 Scope ID를 확인하세요.");
        var term=keyword.strip().toLowerCase(java.util.Locale.ROOT);
        return guard.readScoped("apis:edit",actor->ScopeReference.available(authority.operating(actor),actor)
                .filter(ref->(ref.server()+" "+ref.scope()).toLowerCase(java.util.Locale.ROOT).contains(term))
                .sorted(java.util.Comparator.comparing((ScopeReference ref)->ref.server()).thenComparing(ref->ref.scope()))
                .limit(ListQuery.MAX_SIZE + 1L).toList());
    }

    /** 사용 상태는 운영본의 값이며 진행 단계는 최신 후보의 값이다. */
    public record Row(String code, String name, String source, String endpoint, String target, String path,
                      int timeout, String usage, String stage) {}

    /** 실행 대상은 서버가 확인한 버전과 신청 번호로만 식별한다. */
    public record Detail(String code, long revision, JsonNode document, Long activeRevision, JsonNode active,
                         String stage, UUID approval, String digest, boolean owner, boolean submittedBefore, boolean referencesChanged,
                         boolean edit, boolean status, boolean request, boolean approve, boolean discard, boolean sync, boolean assign, ActionApproval editPolicy, ActionApproval statusPolicy, List<Revalidation> revalidations) {}

    /** 운영 중인 거래에 대한 시스템 재승인 기록이다. 배포 결과는 재승인 여부와 별개다. */
    public record Revalidation(long revision, UUID cause, UUID deployment, java.time.Instant decidedAt, String state) {}

    private List<Revalidation> revalidations(String environment, UUID object) {
        return db.sql("""
                SELECT v.revision,cause.approval_id,j.job_id,child.decided_at,j.state
                  FROM approval_request child
                  JOIN config_version v ON v.version_id=child.target_version_id
                  JOIN approval_request cause ON cause.approval_id=CAST(child.requested_payload->>'cause_approval_id' AS uuid)
                       AND cause.environment=child.environment AND cause.kind='CONFIG'
                  JOIN operation_job j ON j.job_id=CAST(cause.requested_payload->>'deploymentId' AS uuid)
                       AND j.scope=child.environment AND j.kind='SYNC'
                 WHERE child.environment=:env AND v.object_id=:object AND child.kind='CONFIG'
                   AND child.requested_payload->>'decisionBy'='SYSTEM' AND child.status='APPROVED'
                 ORDER BY child.decided_at DESC,child.approval_id DESC LIMIT 10
                """).param("env",environment).param("object",object)
                .query((r,_) -> new Revalidation(r.getLong(1),r.getObject(2,UUID.class),r.getObject(3,UUID.class),
                        r.getTimestamp(4).toInstant(),r.getString(5))).list();
    }

    /** 대상 권한을 먼저 적용한 뒤 정렬·페이지를 계산한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped("apis:view", actor -> select(actor,actor.scope("apis:view"),params,null));
    }

    /** 이 목록을 소유하는 메뉴다. */
    @Override public String menu() { return "apis"; }
    /** 목록과 같은 한글 제목을 사용한다. */
    @Override public String title() { return "거래 등록 관리"; }
    /** 이 목록의 표시 열에는 내려받기 사유를 요구하지 않는다. */
    @Override public boolean reasonRequired() { return false; }

    /** 파일을 만들 때와 전달 직전에 조회 범위를 다시 판정한다. */
    @Override public void authorize(ManagementActor actor) {
        io.utililabs.jag.shared.ObjectActions.download(actor,menu(),false,false);
    }

    /** 승인된 표시 열만 파일로 보낸다. */
    @Override public List<ExcelTable.Column<Row>> columns(java.util.function.BiFunction<String,String,String> label) {
        return List.of(
                column("거래 코드",26,row -> row.code()),
                column("거래 이름",34,row -> row.name()),
                column("SRC",42,row -> row.source()),
                column("SRC Endpoint",52,row -> row.endpoint()),
                column("TGT",42,row -> row.target()),
                column("TGT Endpoint",52,row -> row.path()),
                column("응답 제한 시간",20,row -> row.timeout()),
                column("사용 상태",16,r -> label.apply("USE_STATE",r.usage())),
                column("진행 단계",20,r -> label.apply("CANDIDATE_STAGE",r.stage())));
    }

    /** 행 권한은 검색과 상한보다 먼저 적용한다. */
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> request,int maximum) {
        return select(actor,io.utililabs.jag.shared.ObjectActions.download(actor,menu(),false,false).view(),request,maximum).items();
    }

    PageResult<Row> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> params,
                                   Integer maximum) {
        return scope.filterConfiguration(SCHEMA.read(params))
                .and(FILTER).bind("env",actor.environment()).<Row>pageOrExport(db,COLUMNS,FROM,(r,_) ->
                        new Row(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),
                                r.getString(6),r.getInt(7),r.getString(8),r.getString(9)),maximum);
    }

    /** 검색 결과에는 참조에 쓰는 ID·통신 키·방향만 포함하며 주소·인증 설정은 전달하지 않는다. */
    public record Channel(String adapter, String channel, String function) {}

    /** 거래 작성자는 관리 메뉴 권한과 별개로 운영 통신 설정만 선택할 수 있다. 검색어는 와일드카드로 해석하지 않는다. */
    public List<Channel> channels(String keyword) {
        if (keyword.length() > 97) throw SafeFailure.invalid("keyword", "검색어는 97자 이하로 입력하세요.");
        return guard.readScoped("apis:edit", actor -> {
            // 수신이 많아도 송신 후보가 사라지지 않게 한 번 읽고 방향별로 초과 여부까지 반환한다.
            return db.sql("""
                    WITH candidates AS (
                        SELECT o.object_code AS adapter,c->>'key' AS channel,c->>'function' AS direction,
                               lower(concat_ws(' ',o.object_code,c->>'key')) AS label
                          FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
                          CROSS JOIN LATERAL jsonb_array_elements(v.document->'channels') c
                         WHERE o.environment=:env AND o.object_type='ADAPTER' AND o.state='ACTIVE'
                           AND v.document->>'enabled'='true' AND c->>'enabled'='true'
                           AND c->>'function' IN ('SERVER','CLIENT')
                    ), ranked AS (
                        SELECT adapter,channel,direction,row_number() OVER (
                            PARTITION BY direction ORDER BY (label=lower(:keyword)) DESC,adapter,channel
                        ) AS position_no FROM candidates WHERE strpos(label,lower(:keyword))>0
                    )
                    SELECT adapter,channel,direction FROM ranked
                     WHERE position_no<=:cap ORDER BY direction,position_no
                    """).param("env",actor.environment()).param("keyword",keyword.strip()).param("cap",ListQuery.MAX_SIZE + 1)
                    .query((r,_) -> new Channel(r.getString(1),r.getString(2),r.getString(3))).list();
        });
    }

    /** 승인 상세를 대신하지 않는다. 적용에 필요한 최신 승인 번호만 돌려준다. */
    public Detail detail(String code) {
        return guard.readScoped("apis:view", actor -> db.sql("""
                SELECT o.object_id,v.revision,v.document,v.created_by,v.state,live.revision,live.document,
                       a.approval_id,encode(a.digest,'hex'),
                       EXISTS (SELECT 1 FROM approval_request ar JOIN config_version cv ON cv.version_id=ar.target_version_id
                                WHERE cv.object_id=o.object_id),
                       EXISTS (SELECT 1 FROM config_reference edge JOIN config_object dep USING(object_id)
                                WHERE edge.from_version_id=v.version_id AND dep.current_version_id IS DISTINCT FROM edge.to_version_id
                                  AND NOT EXISTS (SELECT 1 FROM approval_request ar
                                      WHERE ar.status IN ('SUBMITTED','APPROVED') AND ar.environment=o.environment
                                        AND ar.requested_payload->'members' @> jsonb_build_array(
                                            jsonb_build_object('version',v.version_id),jsonb_build_object('version',edge.to_version_id))))
                        OR EXISTS (SELECT 1 FROM approval_request req
                                    CROSS JOIN LATERAL jsonb_array_elements_text(req.requested_payload->'candidate'->'dependencies') ref
                                    JOIN config_version dv ON dv.version_id=CAST(ref.value AS uuid)
                                    JOIN config_object dep ON dep.object_id=dv.object_id
                                   WHERE req.target_version_id=v.version_id AND req.status IN ('SUBMITTED','APPROVED')
                                     AND dep.current_version_id IS DISTINCT FROM dv.version_id
                                     AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(req.requested_payload->'members') m
                                         WHERE m->>'version'=ref.value))
                FROM
                """ + FROM + """
                LEFT JOIN approval_request a ON (a.target_version_id=v.version_id OR
                      a.requested_payload->'members' @> jsonb_build_array(jsonb_build_object('version',v.version_id)))
                      AND a.environment=o.environment
                      AND a.kind='CONFIG' AND a.status='APPROVED' AND a.requested_payload->'candidate' IS NOT NULL
                WHERE
                """ + FILTER + " AND o.object_code=:code")
                .param("env",actor.environment()).param("code",code).query((r,_) -> {
                    var object = JdbcRows.required(r, 1, UUID.class);
                    actor.requireObject("apis:view",object);
                    var json = JsonMapper.shared();
                    return new Detail(code,r.getLong(2),json.readTree(r.getString(3)),
                            r.getObject(6,Long.class),r.getString(7)==null ? null : json.readTree(r.getString(7)),
                            r.getString(5),r.getObject(8,UUID.class),r.getString(9),actor.userId().equals(r.getObject(4,UUID.class)),
                            r.getBoolean(10),r.getBoolean(11),actor.scope("apis:edit").allows(object),
                            actor.scope("apis:status").allows(object),actor.scope("apis:request").allows(object),
                            actor.scope("apis:approve").allows(object),actor.scope("apis:delete-draft").allows(object),
                            actor.scope("apis:sync").allows(object),actor.scope("apis:assign").allows(object)
                                    && actor.scope("value-assignment:view").present(),
                            ActionApproval.resolve(db,actor,"apis:edit",object),
                            ActionApproval.resolve(db,actor,"apis:status",object),
                            actor.can("deployment-history:view") ? revalidations(actor.environment(),object) : null);
                }).optional().orElseThrow(SafeFailure::missing));
    }
}
