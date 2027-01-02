package io.utililabs.jag.approval.request;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.shared.excel.ListReport;
import io.utililabs.jag.shared.excel.ExcelTable;
import static io.utililabs.jag.shared.excel.ListReport.column;
import io.utililabs.jag.configuration.ConfigurationType;
import tools.jackson.databind.JsonNode;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import io.utililabs.jag.configuration.ActionApproval;
import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.configuration.ApprovalScopeRules;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 승인 관리와 본인 신청 내역이 같은 불변 신청 자료를 읽는다. 권한 필터는 집계와 화면 페이징 전에 적용한다. */
public final class TradeApprovalQuery implements ListReport<TradeApprovalQuery.Row> {
    private static final String SOURCE = """
            approval_request a JOIN config_version v ON v.version_id=a.target_version_id
            JOIN config_object o ON o.object_id=v.object_id AND o.environment=a.environment
            JOIN admin_user u ON u.user_id=a.actor LEFT JOIN admin_user d ON d.user_id=a.approver
            LEFT JOIN config_version b ON b.object_id=o.object_id
                 AND b.version_id=CAST(a.requested_payload->>'baseVersion' AS uuid)
            """;
    private static final String VISIBLE = "a.kind='CONFIG' AND a.requested_payload->'candidate' IS NOT NULL AND a.environment=:env AND " + ApprovalDocuments.VISIBLE;
    private static final String STATE = "CASE WHEN a.status='SUBMITTED' THEN 'PENDING' ELSE a.status END";
    private static final String TYPE = "a.requested_payload->>'requestType'";
    private static final String ROUTE = """
            (SELECT string_agg((s->>'adapter')||'-'||(s->>'channel'),', ' ORDER BY idx)
               FROM jsonb_array_elements(v.document->'sources') WITH ORDINALITY AS src(s,idx))
            ||' → '||(v.document->'target'->>'adapter')||'-'||(v.document->'target'->>'channel')
            """;
    private static final ListSchema LIST = new ListSchema("-requestedAt", "a.approval_id",
            ListField.text("id","CAST(a.approval_id AS text)"), ListField.text("code","o.object_code"),
            ListField.text("name","v.document->>'name'"), ListField.text("endpoint","v.document->>'inboundPath'"),
            ListField.text("route",ROUTE), ListField.exact("type",TYPE), ListField.text("requester","u.login_id"),
            ListField.time("requestedAt","a.submitted_at"), ListField.exact("state",STATE));
    private static final String COLUMNS = """
            a.requested_payload->'candidate'->>'menu' AS menu,o.object_type,o.object_id,a.approval_id,encode(a.digest,'hex') AS digest,o.object_code,v.revision,
            v.document->>'name' AS name,v.document->>'inboundPath' AS endpoint,
            u.login_id,a.actor AS applicant_id,a.submitted_at,
            b.version_id IS NOT NULL AND (v.document->'enabled') IS DISTINCT FROM (b.document->'enabled') AS state_changed,
            (v.document - 'enabled') IS DISTINCT FROM (b.document - 'enabled')
                OR v.secret_cipher IS DISTINCT FROM b.secret_cipher AS content_changed,
            (SELECT jsonb_agg(jsonb_build_array(item->>'menu',item->>'object',
                        mb.version_id IS NOT NULL AND (mv.document->'enabled') IS DISTINCT FROM (mb.document->'enabled'),
                        (mv.document - 'enabled') IS DISTINCT FROM (mb.document - 'enabled')
                            OR mv.secret_cipher IS DISTINCT FROM mb.secret_cipher))
               FROM jsonb_array_elements(a.requested_payload->'members') item
               LEFT JOIN config_version mv ON mv.version_id=CAST(item->>'version' AS uuid)
                  AND mv.object_id=CAST(item->>'object' AS uuid) AND a.actor=:viewer
               LEFT JOIN config_version mb ON mb.object_id=mv.object_id
                  AND mb.version_id=CAST(a.requested_payload->'bases'->>(item->>'object') AS uuid)) AS member_keys,
            """ + ROUTE + " AS route," + TYPE + " AS request_type," + STATE + " AS request_state";
    private final List<ConfigurationType<?>> types;
    private final ManagementGuard guard;
    private final JdbcClient db;

    /** 관리 역할에서 공통 읽기 트랜잭션과 권한 가드를 사용한다. */
    public TradeApprovalQuery(ManagementGuard guard, JdbcClient db,List<ConfigurationType<?>> types) {
        this.types=List.copyOf(types);
        this.guard = guard;
        this.db = db;
    }

    /** 요약값은 신청 결정에 다시 제출한다. 이름·경로·통신 설정은 신청 당시 값이다. */
    public record Row(UUID id, String digest, String code, long revision, String name, String endpoint, String route,
                      String type, String requester, Instant requestedAt, String state, boolean canApprove, boolean mine,String menu) {}

    /** 한 파일에 들어 있던 모든 후보와 신청 당시의 운영본이다. 비밀이 포함된 문서는 조회하지 않는다. */
    public record Member(String menu,String code,long revision,JsonNode before,JsonNode document) {}

    /** 승인 당시 기준이 된 원본과 후보를 분리한다. 등록 신청에는 이전 문서가 없다. */
    public record Detail(Row row, String environment, String reason, JsonNode before, JsonNode document,
                         String decider, Instant decidedAt, String decisionReason, boolean canApprove,
                         Long calls, Integer clientCount, List<String> related, boolean canWithdraw, boolean referencesChanged,List<Member> members) {}

    /** 본인 내역은 로그인한 사용자를 기준으로 제한하고, 공용 승인함에서는 거래 객체 범위를 사용한다. */
    public PageResult<Row> list(boolean mine, Map<String,List<String>> parameters) {
        return guard.readScoped(mine?"api-requests:view":"approvals:view", actor -> select(actor,parameters,mine,null));
    }

    /** 이 목록을 소유하는 메뉴다. */
    @Override public String menu() { return "api-requests"; }
    /** 목록과 같은 한글 제목을 사용한다. */
    @Override public String title() { return "거래 신청 내역"; }
    /** 이 목록의 표시 열에는 내려받기 사유를 요구하지 않는다. */
    @Override public boolean reasonRequired() { return false; }

    /** 파일을 만들 때와 전달 직전에 조회 범위를 다시 판정한다. */
    @Override public void authorize(ManagementActor actor) {
        ListReport.super.authorize(actor);
        if (!actor.scope("apis:view").present()) throw SafeFailure.forbidden();
    }

    /** 승인된 표시 열만 파일로 보낸다. */
    @Override public List<ExcelTable.Column<Row>> columns(java.util.function.BiFunction<String,String,String> label) {
        return List.of(
                column("신청 ID",42,element -> element.id()),
                column("거래 코드",26,element -> element.code()),
                column("거래 이름",34,element -> element.name()),
                column("SRC Endpoint",52,element -> element.endpoint()),
                column("SRC → TGT",55,element -> element.route()),
                column("유형",18,r -> label.apply("REQUEST_TYPE",r.type())),
                column("신청자",24,element -> element.requester()),
                column("신청일시",24,r -> ListReport.time(r.requestedAt())),
                column("승인 상태",20,r -> label.apply("APPROVAL_STATE",r.state())));
    }

    /** 행 권한은 검색과 상한보다 먼저 적용한다. */
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> request,int maximum) {
        return select(actor,request,true,maximum).items();
    }

    private PageResult<Row> select(ManagementActor actor,Map<String,List<String>> parameters,
                                   boolean mine,Integer maximum) {
        if (!mine) actor.require("approvals:view");
        var governed=ActionApproval.menus(db);
        // 먼저 영역·객체별 조회 권한을 적용한다. 승인함에 없는 건은 검색 건수에도 포함하지 않는다.
        var rights=types.stream()
                .map(t->{
                    var view=actor.scope(t.menu()+":view");
                    return Map.of("primary_ok",governed.contains(t.menu()) && (!mine || "apis".equals(t.menu())),
                            "menu",t.menu(),"kind",t.kind().name(),"full_access",view.all(),"ids",view.exceptions());
                }).toList();
        var query=LIST.read(parameters).bind("env",actor.environment()).bind("viewer",actor.userId()).and(VISIBLE).and("""
                EXISTS (WITH rights AS (
                          SELECT * FROM jsonb_to_recordset(CAST(:rights AS jsonb))
                            AS p(primary_ok boolean,menu text,kind text,full_access boolean,ids jsonb)
                        )
                        SELECT 1 FROM rights p
                         WHERE p.primary_ok AND p.menu=a.requested_payload->'candidate'->>'menu' AND p.kind=o.object_type
                           AND p.full_access <> (p.ids @> to_jsonb(o.object_id))
                           AND NOT EXISTS (
                               SELECT FROM jsonb_array_elements(a.requested_payload->'members') item
                                WHERE NOT EXISTS (
                                    SELECT FROM rights m WHERE m.menu=item->>'menu'
                                      AND m.full_access <> (m.ids @> (item->'object')))))
                ""","rights",JsonMapper.shared().writeValueAsString(rights));
        if (mine) {
            actor.require("api-requests:view");
            query.and("a.actor=:self","self",actor.userId());
        }
        // 목록 한 번당 정책을 한 번만 읽고, 같은 메뉴에서도 행별 대상과 묶음 전체로 판정한다.
        var policies = new ApprovalScopeRules(db,actor);
        return query.pageOrExport(db,COLUMNS,SOURCE,(r,_) -> row(actor,r,policies,governed),maximum);
    }

    /** 신청자 전용 경로에서 다른 신청자의 신청 번호를 지정해도 본문을 반환하지 않는다. */
    public Detail detail(boolean mine, UUID id) {
        return guard.readScoped(mine?"api-requests:view":"approvals:view", actor -> {
            actor.require(mine ? "api-requests:view" : "approvals:view");
            return JdbcRows.existing(db.sql("SELECT " + COLUMNS + """
                     ,a.actor,a.request_reason,
                    """ + ApprovalDocuments.COMPARISON + """
                    ,
                     CASE WHEN a.requested_payload->>'approvalMode'='SKIP' THEN '시스템 결정 · 결재 생략'
                          ELSE d.login_id END AS decider,a.decided_at,a.decision_reason,
                     jsonb_array_length(COALESCE(a.requested_payload->'members','[]'::jsonb)) AS member_count,
                     EXISTS (SELECT 1 FROM jsonb_array_elements(
                               CASE WHEN jsonb_array_length(a.requested_payload->'members')>0
                                 THEN a.requested_payload->'members' ELSE jsonb_build_array(a.requested_payload->'candidate') END
                             ) member
                              CROSS JOIN LATERAL jsonb_array_elements_text(member->'dependencies') ref
                              JOIN config_version dep ON dep.version_id=CAST(ref.value AS uuid)
                              JOIN config_object obj ON obj.object_id=dep.object_id
                             WHERE obj.current_version_id IS DISTINCT FROM dep.version_id
                               AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(a.requested_payload->'members') other
                                               WHERE other->>'version'=ref.value)) AS changed_refs FROM
                    """ + SOURCE + " WHERE " + VISIBLE + " AND a.approval_id=:id AND (:allRows OR a.actor=:self)")
                    .param("env",actor.environment()).param("id",id).param("viewer",actor.userId()).param("allRows",!mine).param("self",actor.userId())
                    .query((r,_) -> detail(actor, mine, r)).optional());
        });
    }

    private Detail detail(ManagementActor actor, boolean mine, ResultSet r) throws SQLException {
        var object = JdbcRows.required(r, "object_id", UUID.class);
        var menu=r.getString("menu");
        var kind=r.getString("object_type");
        var governed=ActionApproval.menus(db);
        boolean trade="apis".equals(menu);
        if (mine && !trade || !governed.contains(menu) || types.stream().noneMatch(t->
                t.menu().equals(menu) && t.kind().name().equals(kind))) throw SafeFailure.missing();
        actor.requireObject(menu+":view",object);
        var original = r.getString("original");
        var decided = r.getTimestamp("decided_at");
        var json = JsonMapper.shared();
        var row = row(actor,r,new ApprovalScopeRules(db,actor),governed);
        var candidate = json.readTree(r.getString("candidate"));
        // 통계·호출자·다른 거래의 집계도 원래 조회 권한 밖의 건수를 노출하지 않는다.
        Long calls = null;
        if (trade && actor.scope("statistics:view").allows(object)) {
            var usage = db.sql("""
                SELECT sum(cnt) FROM api_usage_hourly WHERE api_id=:code
                   AND bucket_hour>=date_trunc('hour',CURRENT_TIMESTAMP)-interval '23 hours'
                """).param("code",row.code()).query(Long.class).optional();
            calls = JdbcRows.nullable(usage);
        }
        Integer clients = trade && actor.scope("clients:view").allows(null) ? db.sql("""
                SELECT count(DISTINCT g.client_id) FROM api_access_grant g JOIN oauth_client c USING(client_id)
                  JOIN config_object o ON o.object_id=c.object_id
                 WHERE g.api_id=:object AND g.state='ACTIVE' AND c.state='ACTIVE' AND o.environment=:env
                   AND g.valid_from<=CURRENT_TIMESTAMP AND g.valid_to>CURRENT_TIMESTAMP
                """).param("object", object).param("env",actor.environment()).query(Integer.class).single() : null;
        var scope = actor.scope("apis:view");
        var related = !trade ? List.<String>of() : db.sql("""
                SELECT o.object_code FROM config_object o JOIN config_version v ON v.version_id=o.current_version_id
                 WHERE o.environment=:env AND o.object_type='TRADE' AND o.state='ACTIVE' AND o.object_id<>:object
                   AND v.document->'target'->>'adapter'=:adapter AND v.document->'target'->>'channel'=:channel
                   AND (:allRows <> (o.object_id=ANY(:exceptions))) ORDER BY o.object_code LIMIT 101
                """).param("env",actor.environment()).param("object",object).param("adapter",candidate.at("/target/adapter").asString())
                .param("channel",candidate.at("/target/channel").asString()).param("allRows",scope.all())
                .param("exceptions",scope.exceptions().toArray(UUID[]::new)).query(String.class).list();
        var members = members(actor,row.id(),r.getInt("member_count"));
        return new Detail(row, actor.environment(), r.getString("request_reason"),
                original == null ? null : json.readTree(original),
                candidate, r.getString("decider"),
                decided == null ? null : decided.toInstant(), r.getString("decision_reason"),
                !mine && row.canApprove(),calls,clients,related,
                mine && actor.scope("api-requests:edit").allows(row.id()) && actor.scope("apis:request").allows(object) && groupAllowed(actor,r,":request",governed),
                r.getBoolean("changed_refs"),members);
    }

    private List<Member> members(ManagementActor actor,UUID id,int count) {
        if (count==0) return List.of();
        if (count>ConfigurationBatch.MAX_OBJECTS) throw SafeFailure.conflict();
        var json = JsonMapper.shared();
        var result = db.sql("""
                SELECT o.object_id, item->>'menu',o.object_code,v.revision,
                """ + ApprovalDocuments.COMPARISON + """
                  FROM approval_request a
                  CROSS JOIN LATERAL jsonb_array_elements(a.requested_payload->'members') WITH ORDINALITY AS x(item,seq)
                  JOIN config_object o ON o.object_id=CAST(item->>'object' AS uuid) AND o.environment=a.environment
                  JOIN config_version v ON v.version_id=CAST(item->>'version' AS uuid) AND v.object_id=o.object_id
                  LEFT JOIN config_version b ON b.object_id=o.object_id
                    AND b.version_id=CAST(a.requested_payload->'bases'->>CAST(o.object_id AS text) AS uuid)
                 WHERE a.approval_id=:id AND a.environment=:env AND a.kind='CONFIG'
                   AND v.digest=decode(item->>'digest','hex') AND
                """ + ApprovalDocuments.VISIBLE + """
                   AND a.digest=sha256(convert_to(CAST(a.requested_payload AS text),'UTF8'))
                 ORDER BY seq
                """).param("id",id).param("env",actor.environment()).query((r,_) -> {
                    actor.requireObject(r.getString(2)+":view",r.getObject(1,UUID.class));
                    return new Member(r.getString(2),r.getString(3),r.getLong(4),
                            r.getString(5)==null ? null : json.readTree(r.getString(5)),json.readTree(r.getString(6)));
                }).list();
        if (result.size()!=count) throw SafeFailure.conflict();
        return result;
    }

    // 신청 목록에서도 대표 거래 외의 객체 권한을 반영한다. 문서 내용은 목록으로 가져오지 않는다.
    private static boolean groupAllowed(ManagementActor actor,ResultSet r,String action,java.util.Set<String> governed) throws SQLException {
        String members = r.getString("member_keys");
        if (members == null) return true;
        for (var key : JsonMapper.shared().readTree(members)) {
            String menu = key.get(0).asString();
            var object = UUID.fromString(key.get(1).asString());
            if (!actor.scope(menu+":view").allows(object)
                    || (governed.contains(menu) && !actor.scope(menu+action).allows(object))) return false;
        }
        return true;
    }

    private ActionApproval policy(ApprovalScopeRules rules,String menu,UUID id,boolean state,boolean content) {
        var edit = rules.resolve(menu+":edit",id);
        if (!state || types.stream().noneMatch(type -> type.menu().equals(menu) && type.separateStatus())) return edit;
        return ActionApproval.combine(edit,rules.resolve(menu+":status",id),true,content);
    }

    // 본인의 묶음은 필수인 모든 행위에서 즉시 승인이 허용되어야 한다. 다른 신청자는 승인 권한만 검사한다.
    private boolean selfAllowed(ApprovalScopeRules rules,ResultSet r,java.util.Set<String> governed) throws SQLException {
        String members = r.getString("member_keys");
        if (members == null) return policy(rules,r.getString("menu"),r.getObject("object_id",UUID.class),
                r.getBoolean("state_changed"),r.getBoolean("content_changed")).instant();
        for (var key : JsonMapper.shared().readTree(members)) {
            String menu = key.get(0).asString();
            if (!governed.contains(menu)) continue;
            var rule = policy(rules,menu,UUID.fromString(key.get(1).asString()),key.get(2).asBoolean(),key.get(3).asBoolean());
            if (rule.required() && !rule.instant()) return false;
        }
        return true;
    }

    private Row row(ManagementActor actor, ResultSet r, ApprovalScopeRules rules,java.util.Set<String> governed) throws SQLException {
        boolean mine = actor.userId().equals(r.getObject("applicant_id",UUID.class));
        boolean allowed = "PENDING".equals(r.getString("request_state"))
                && actor.scope(r.getString("menu")+":approve").allows(r.getObject("object_id",UUID.class))
                && groupAllowed(actor,r,":approve",governed) && (!mine || selfAllowed(rules,r,governed));
        return new Row(r.getObject("approval_id",UUID.class), r.getString("digest"), r.getString("object_code"),
                r.getLong("revision"),r.getString("name"),r.getString("endpoint"),r.getString("route"),
                r.getString("request_type"),r.getString("login_id"),r.getTimestamp("submitted_at").toInstant(),
                r.getString("request_state"),allowed,mine,r.getString("menu"));
    }
}
