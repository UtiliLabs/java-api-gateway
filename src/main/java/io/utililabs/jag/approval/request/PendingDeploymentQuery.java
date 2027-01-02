package io.utililabs.jag.approval.request;

import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.configuration.DeploymentPolicy;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.shared.*;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 승인 묶음을 한 행으로 읽는다. 구성원 전부의 조회 범위와 최신 여부를 확인한 뒤 검색·집계한다. */
public final class PendingDeploymentQuery {
    static final String VIEW = "sync-management:view";
    private static final JsonMapper JSON = JsonMapper.shared();
    private static final ListSchema SCHEMA = new ListSchema("-approved","a.approval_id",
            ListField.text("id","CAST(a.approval_id AS text)"),ListField.text("code","g.codes"),ListField.text("name","g.names"),
            ListField.time("approved","a.decided_at"),ListField.text("reason","a.request_reason"));
    private static final String SOURCE = """
            approval_request a
            LEFT JOIN operation_job j ON j.job_id=CAST(a.requested_payload->>'deploymentId' AS uuid)
                AND j.kind='SYNC' AND j.scope=a.environment
            CROSS JOIN LATERAL (
                SELECT CASE WHEN a.requested_payload->'candidate' IS NULL THEN a.requested_payload->'changes'
                            WHEN jsonb_array_length(a.requested_payload->'members')>0 THEN a.requested_payload->'members'
                            ELSE jsonb_build_array(a.requested_payload->'candidate') END AS members
            ) src
            CROSS JOIN LATERAL (
                SELECT string_agg(o.object_code,', ' ORDER BY m.ord) AS codes,
                       string_agg(h.document->>'name',', ' ORDER BY m.ord) AS names,
                       array_agg(DISTINCT x->>'menu') AS menus,
                       bool_and((rights.sync_all <> (rights.sync_ids @> to_jsonb(o.object_id)))
                                AND owners.can_sync) AS executable,
                       jsonb_agg(jsonb_build_object('object',o.object_id,'menu',x->>'menu','code',o.object_code,
                           'name',h.document->>'name','version',x->>'version','revision',h.revision,
                           'live',live.revision,'kind',o.object_type) ORDER BY m.ord) AS entries
                  FROM jsonb_array_elements(src.members) WITH ORDINALITY AS m(x,ord)
                  JOIN config_object o ON o.object_id=CAST(x->>'object' AS uuid) AND o.environment=a.environment
                       AND o.state<>'RETIRED' AND o.object_code=x->>'code'
                  JOIN LATERAL (
            """ + ConfigurationRows.LATEST + """
                  ) h ON true
                  LEFT JOIN config_version live ON live.version_id=o.current_version_id
                  JOIN jsonb_to_recordset(CAST(:rights AS jsonb))
                         AS rights(menu text,kind text,view_all boolean,view_ids jsonb,sync_all boolean,sync_ids jsonb)
                    ON rights.menu=x->>'menu' AND rights.kind=o.object_type
                   AND rights.view_all <> (rights.view_ids @> to_jsonb(o.object_id))
                  -- 주소만 교체해 그룹 버전이 바뀌지 않아도 현재 수신 그룹의 조회·동기화 범위를 지킨다.
                  CROSS JOIN LATERAL (
                    SELECT COALESCE(bool_and(rights.view_all <> (rights.view_ids @> to_jsonb(p.object_id))),true) can_view,
                           COALESCE(bool_and(rights.sync_all <> (rights.sync_ids @> to_jsonb(p.object_id))),true) can_sync
                      FROM config_reference r JOIN config_object p ON p.current_version_id=r.from_version_id
                     WHERE o.object_type='ALERT_CHANNEL' AND r.object_id=o.object_id AND r.relation_kind='DELIVERY'
                       AND p.environment=o.environment AND p.object_type=o.object_type
                  ) owners
                 WHERE owners.can_view AND ((h.version_id=CAST(x->>'version' AS uuid) AND h.state='APPROVED'
                         AND h.version_id IS DISTINCT FROM o.current_version_id)
                      OR (x->>'version' IS NULL AND h.version_id=o.current_version_id
                         AND h.document->>'enabled'='false' AND h.state='APPROVED'
                         AND ((x->>'retiredVersion'=h.version_id::text
                              AND COALESCE(o.updated_at,o.created_at)<=COALESCE(j.completed_at,a.decided_at))
                           OR (x->>'retiredVersion' IS NULL AND j.state='FAILED'
                               AND COALESCE(o.updated_at,o.created_at)<=j.completed_at))))
                         AND (j.job_id IS NULL OR NOT EXISTS (SELECT 1 FROM operation_job newer
                            WHERE newer.scope=a.environment AND newer.kind='SYNC' AND newer.created_at>j.created_at
                              AND newer.payload->>'cause'='SAVE'
                              AND newer.payload->'changes' @> jsonb_build_array(jsonb_build_object('object',o.object_id))))
                   AND NOT EXISTS (SELECT 1 FROM operation_job busy WHERE busy.scope=a.environment AND busy.kind='SYNC'
                        AND busy.state IN ('RUNNING','PENDING')
                        AND busy.payload->'changes' @> jsonb_build_array(jsonb_build_object('object',o.object_id)))
                HAVING count(*)=jsonb_array_length(src.members) AND count(*)>0
            ) g
            """;
    private static final String FILTER = """
            a.environment=:env AND a.kind='CONFIG' AND a.status='APPROVED' AND a.validated_at IS NOT NULL
            AND (a.requested_payload->'candidate' IS NOT NULL OR
                (j.state='FAILED' AND j.payload->>'cause'='SAVE' AND a.requested_payload->'changes'=j.payload->'changes')
                OR (a.requested_payload->>'decisionBy'='SYSTEM' AND a.requested_payload->>'deploymentId' IS NULL
                    AND jsonb_typeof(a.requested_payload->'changes')='array'))
            AND a.digest=sha256(convert_to(CAST(a.requested_payload AS text),'UTF8'))
            AND NOT EXISTS (
                SELECT 1 FROM operation_job scheduled_job
                 WHERE scheduled_job.scope=a.environment AND scheduled_job.kind='SYNC' AND scheduled_job.state='SCHEDULED'
                   AND scheduled_job.job_id IS DISTINCT FROM CAST(:reservation AS uuid)
                   AND scheduled_job.payload#>'{evidence,evidence,selected}' @>
                       jsonb_build_array(jsonb_build_object('id',a.approval_id)))
            """;
    private static final String COLUMNS = """
            a.approval_id,encode(a.digest,'hex'),a.decided_at,a.request_reason,g.entries,
            a.requested_payload->'candidate' IS NULL,g.executable,j.last_error,
            a.requested_payload->>'approvalMode'='SKIP'
            """;
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final List<ConfigurationType<?>> types;

    /** 설정 소유권은 서버의 형식 카탈로그에서만 가져온다. */
    public PendingDeploymentQuery(ManagementGuard guard,JdbcClient db,List<ConfigurationType<?>> types) {
        this.guard=guard;
        this.db=db;
        this.types=List.copyOf(types);
    }

    /** 한 묶음에서 일부 행을 제외하여 적용할 수 없다. */
    public record Entry(UUID object,String menu,String code,String name,UUID version,long revision,Long live,
                        io.utililabs.jag.configuration.ConfigurationKind kind) {}
    /** 승인과 시스템 저장은 승인 경로가 다르며 동일한 적용 권한이 필요하다. */
    public record Row(UUID id,String digest,OffsetDateTime approved,String reason,List<Entry> entries,
                      boolean system,boolean executable,String failure,boolean skipped) {}
    /** 확인창을 열 때 표시한 승인 번호와 원문 요약값이다. */
    public record Selection(UUID id,String digest) {}

    /** 메뉴 선택은 조회한 페이지의 행이 아니라 서버 등록 형식과 실효 권한을 기준으로 한다. */
    public List<String> menus() {
        return guard.readScoped(VIEW,actor -> {
            actor.require(VIEW);
            return types.stream().map(t->t.menu()).distinct()
                    .filter(m->actor.scope(m+":view").intersect(actor.scope(m+":sync")).present()).sorted().toList();
        });
    }

    /** 조회 권한만 있는 사용자는 허용된 묶음의 내용만 볼 수 있다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.readScoped(VIEW,actor -> query(actor,params).page(db,COLUMNS,SOURCE,PendingDeploymentQuery::row));
    }

    /** 상세에서 확인한 메뉴·객체 유형·코드·변경 번호가 모두 맞는 묶음만 반환한다. 부분 문자열 검색을 사용하지 않는다. */
    public List<Row> item(String menu,String kind,String code,long revision) {
        return guard.readScoped(VIEW,actor->query(actor,Map.of()).and("""
                g.executable AND g.entries @> jsonb_build_array(jsonb_build_object(
                    'menu',CAST(:menu AS text),'kind',CAST(:kind AS text),'code',CAST(:code AS text),'revision',CAST(:revision AS bigint)))
                ""","menu",menu).bind("kind",kind).bind("code",code).bind("revision",revision)
                .all(db,COLUMNS,SOURCE,PendingDeploymentQuery::row,1));
    }

    /** 선택, 지정 메뉴, 전체 범위 모두 같은 조건으로 실행 직전 다시 읽는다. */
    List<Row> resolve(ManagementActor actor,List<Selection> selected,String menu,Map<String,List<String>> filters) {
        return resolve(actor,selected,menu,filters,null);
    }

    // 예약 번호는 DB에서 읽은 실행 작업만 전달한다. 사용자 필터에서 예약 제외 조건을 바꾸지 못한다.
    List<Row> resolve(ManagementActor actor,List<Selection> selected,String menu,Map<String,List<String>> filters,UUID reservation) {
        var conditions=new java.util.HashMap<>(filters==null ? Map.<String,List<String>>of() : filters);
        var fresh=conditions.remove("newOnly");
        var query=query(actor,conditions).bind("reservation",reservation).and("g.executable");
        if (fresh!=null) {
            if (!List.of("true").equals(fresh) || menu==null || selected!=null)
                throw SafeFailure.invalid("newOnly","신규 적용 메뉴를 선택하세요.");
            // 혼합 묶음을 임의로 쪼개거나 기존 설정까지 변경하지 않는다.
            query.and("""
                    NOT EXISTS (SELECT 1 FROM jsonb_array_elements(g.entries) e
                        WHERE e->>'live' IS NOT NULL OR e->>'version' IS NULL OR e->>'menu'<>:menu)
                    """);
        }
        if (menu!=null) query.and(":menu=ANY(g.menus)","menu",menu);
        if (selected!=null) {
            if (selected.isEmpty() || selected.size()>ConfigurationBatch.MAX_OBJECTS ||
                    selected.stream().anyMatch(s->s==null || s.id()==null || s.digest()==null) ||
                    selected.stream().map(value -> value.id()).distinct().count()!=selected.size())
                throw SafeFailure.invalid("selected","중복 없이 적용 대상을 선택하세요.");
            query.and("a.approval_id=ANY(:ids)","ids",selected.stream().map(value -> value.id()).toArray(UUID[]::new));
        }
        var rows=query.all(db,COLUMNS,SOURCE,PendingDeploymentQuery::row,ConfigurationBatch.MAX_OBJECTS);
        if (selected!=null && (rows.size()!=selected.size() ||
                rows.stream().anyMatch(r->!selected.contains(new Selection(r.id(),r.digest()))))) throw SafeFailure.conflict();
        if (rows.isEmpty()) throw SafeFailure.invalid("selected","권한 범위 안에 처리할 대기 건이 없습니다.");
        // 한도를 낮춰도 기존 파일 신청은 쪼개지 않고 단독으로 처리할 수 있어야 한다.
        int limit=rows.size()==1 ? ConfigurationBatch.MAX_OBJECTS : DeploymentPolicy.read(db,actor.environment()).maxItems();
        if (rows.stream().mapToInt(r->r.entries().size()).sum()>limit)
            throw SafeFailure.invalid("selected","한 번에 설정 "+limit+"건까지 처리할 수 있습니다. 큰 묶음은 한 건씩 선택하세요.");
        for (var row : rows) for (var entry : row.entries()) actor.requireObject(entry.menu()+":sync",entry.object());
        return rows;
    }

    private ListQuery query(ManagementActor actor,Map<String,List<String>> params) {
        actor.require(VIEW);
        var rights=types.stream().map(t -> {
            var view=actor.scope(t.menu()+":view");
            var sync=actor.scope(t.menu()+":sync");
            return Map.of("menu",t.menu(),"kind",t.kind().name(),"view_all",view.all(),"view_ids",view.exceptions(),
                    "sync_all",sync.all(),"sync_ids",sync.exceptions());
        }).toList();
        return SCHEMA.read(params).and(FILTER,"env",actor.environment()).bind("rights",JSON.writeValueAsString(rights)).bind("reservation",null);
    }

    private static Row row(java.sql.ResultSet r,int index) throws java.sql.SQLException {
        return new Row(r.getObject(1,UUID.class),r.getString(2),r.getObject(3,OffsetDateTime.class),r.getString(4),
                List.of(JSON.readValue(r.getString(5),Entry[].class)),r.getBoolean(6),r.getBoolean(7),r.getString(8),r.getBoolean(9));
    }
}
