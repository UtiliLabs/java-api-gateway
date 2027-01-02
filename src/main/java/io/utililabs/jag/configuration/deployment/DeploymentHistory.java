package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.ExcelTable;
import io.utililabs.jag.shared.excel.ListReport;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 설정 적용 이력의 목록·상세·엑셀에 동일한 세대 및 인스턴스 검증 기준을 적용한다. */
public final class DeploymentHistory implements ListReport<DeploymentHistory.Row> {
    // 한 노드가 여러 메뉴를 보고한 경우 모든 메뉴의 세대·요약값이 맞아야 한 대를 완료로 센다.
    private static final String NODES = """
            SELECT node_id,boot_id,
                   CASE status WHEN 'SUCCESS' THEN 'APPLIED' WHEN 'RUNNING' THEN 'PENDING'
                               WHEN 'TIMEOUT' THEN 'UNKNOWN' ELSE status END AS result,
                   observed,requested,reason
              FROM (SELECT s.node_id,s.boot_id,
            """ + NodeResult.STATE + """
                       AS status,max(s.acked_at) AS observed,min(s.requested_at) AS requested,
                       min(s.reason_code) AS reason
                      FROM node_deployment_status s WHERE s.job_id=j.job_id GROUP BY s.node_id,s.boot_id
                   ) checked
            """;
    private static final String SOURCE = """
            operation_job j CROSS JOIN LATERAL (
                SELECT count(*) AS total,count(*) FILTER (WHERE result='APPLIED') AS done,
                       count(*) FILTER (WHERE result='FAILED') AS failed,
                       count(*) FILTER (WHERE result='PENDING') AS pending,
                       count(*) FILTER (WHERE result='UNKNOWN') AS uncertain
                  FROM (
            """ + NODES + """
                  ) nodes
            ) x
            """;
    private static final String STATE = """
            CASE WHEN j.state IN ('SCHEDULED','CANCELLED') THEN j.state WHEN j.state='FAILED' THEN 'FAILED'
                 WHEN j.state IN ('PENDING','RUNNING') THEN 'RUNNING'
                 WHEN j.state='PARTIAL' AND x.done>0 THEN 'PARTIAL'
                 WHEN x.failed>0 AND x.done>0 THEN 'PARTIAL'
                 WHEN x.failed>0 THEN 'FAILED'
                 WHEN x.total=0 OR x.total<>x.done THEN 'UNKNOWN'
                 WHEN j.payload->>'cause'='ROLLBACK' THEN 'ROLLED_BACK' ELSE 'APPLIED' END
            """;
    private static final String VERSION = "(CAST(j.payload->>'from' AS bigint)+1)";
    private static final String SUMMARY = """
            concat(CASE j.payload->>'cause' WHEN 'NODE_RESYNC' THEN
                     concat('재적재 · ',CASE WHEN j.payload->'changes'->0->>'menu'='instances' THEN '전체'
                        ELSE COALESCE((SELECT m.display_name FROM admin_menu m
                                WHERE m.route_key=j.payload->'changes'->0->>'menu'),j.payload->'changes'->0->>'menu') END) WHEN 'RETRY' THEN '재적용' WHEN 'ROLLBACK' THEN '롤백' WHEN 'SAVE' THEN '관리 설정 저장' ELSE '승인 적용' END,
                   ' · ',j.payload->'changes'->0->>'code',
                   CASE WHEN jsonb_array_length(j.payload->'changes')>1 THEN
                     concat(' 외 ',jsonb_array_length(j.payload->'changes')-1,'건') ELSE '' END)
            """;
    private static final ListSchema SCHEMA = new ListSchema("-requested","j.job_id",
            ListField.text("id","CAST(j.job_id AS text)"),ListField.external("owner"),
            ListField.time("requested","j.created_at"),ListField.text("version","CAST("+VERSION+" AS text)"),
            ListField.text("changes",SUMMARY),ListField.exact("state",STATE),ListField.number("unknown","x.uncertain"),
            ListField.order("total","x.total"),ListField.order("done","x.done"),ListField.order("failed","x.failed"),
            ListField.order("pending","x.pending"));
    private final JdbcClient db;
    private final AdministratorDirectory directory;
    private final ManagementGuard guard;

    /** 관리자 이름 검색은 기존 보호 색인 조회를 사용한다. */
    public DeploymentHistory(JdbcClient db,AdministratorDirectory directory,ManagementGuard guard) {
        this.db=db;
        this.directory=directory;
        this.guard=guard;
    }

    /** 목표 세대가 아직 없으면 version은 null이다. 실패한 준비 작업은 운영 세대를 바꾸지 않는다. */
    public record Row(UUID id,String changes,Long version,String owner,OffsetDateTime requested,
                      String state,int total,int done,int failed,int pending,int unknown,String reason,OffsetDateTime scheduled,String mode,Integer minimum) {}
    private record Entry(Row row,UUID owner) {}

    /** 적용 작업과 대상 결과는 같은 환경과 권한 안에서만 읽는다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.history(menu()+":view",actor -> select(actor,params,null,null));
    }

    private PageResult<Row> select(ManagementActor actor,Map<String,List<String>> params,Integer maximum,UUID id) {
        var query = SCHEMA.read(params).administrator("owner","j.owner","j.created_at",directory)
                .and("j.scope=:env AND j.kind='SYNC'","env",actor.environment());
        if (id!=null) query.and("j.job_id=:job","job",id);
        var page = query.pageOrExport(db,"j.job_id,"+SUMMARY+","+VERSION+",j.owner,j.created_at,"+STATE+
                ",x.total,x.done,x.failed,x.pending,x.uncertain,j.last_error,j.scheduled_at,COALESCE(j.payload->>'mode','ALL'),"+
                "CAST(COALESCE(j.payload->>'minimum',j.payload->'evidence'->>'minimum') AS integer)",SOURCE,
                (r,_)->new Entry(new Row(r.getObject(1,UUID.class),r.getString(2),r.getObject(3,Long.class),null,
                        r.getObject(5,OffsetDateTime.class),r.getString(6),r.getInt(7),r.getInt(8),r.getInt(9),
                        r.getInt(10),r.getInt(11),r.getString(12),r.getObject(13,OffsetDateTime.class),r.getString(14),r.getObject(15,Integer.class)),r.getObject(4,UUID.class)),maximum);
        var labels = directory.labels(page.items().stream().map(entry -> entry.owner()).filter(Objects::nonNull).collect(java.util.stream.Collectors.<java.util.UUID>toSet()));
        return page.<Row>map(e -> {
            var r=e.row();
            return new Row(r.id(),r.changes(),r.version(),e.owner()==null?"SYSTEM":labels.getOrDefault(e.owner(),"확인 불가"),
                    r.requested(),r.state(),r.total(),r.done(),r.failed(),r.pending(),r.unknown(),r.reason(),r.scheduled(),r.mode(),r.minimum());
        });
    }

    /** 적용 성공일 때만 확인 시각과 실제 적용 버전을 표시한다. */
    public record Node(String id,UUID boot,String state,OffsetDateTime observed,Long durationMs,String reason,boolean canViewInstance) {}
    /** 현재 운영 세대는 페이지나 검색 결과에서 추론하지 않는다. */
    public record Detail(Row row,long current,Long rollbackTo,UUID retryOf,boolean retryable,boolean retryAllowed,boolean withdrawAllowed,boolean restorable,List<Node> nodes,String mode,boolean resync) {}

    /** 이력 상세는 방금 선택한 작업만 다시 읽는다. */
    public Detail detail(UUID id) {
        return guard.scopedHistory(menu()+":view",actor -> {
            var visible=actor.scope("instances:view");
            var item = select(actor,Map.of(),null,id).items().stream().findFirst().orElseThrow(SafeFailure::missing);
            var nodes = db.sql("SELECT n.node_name,x.* FROM operation_job j CROSS JOIN LATERAL ("+NODES+
                    ") x JOIN node_instance n ON n.node_id=x.node_id WHERE j.job_id=:job AND j.scope=:env ORDER BY n.node_name")
                    .param("env",actor.environment()).param("job",id).query((r,_)->{
                        var at = JdbcRows.value(r, "observed", OffsetDateTime.class);
                        var start = JdbcRows.required(r, "requested", OffsetDateTime.class);
                        return new Node(r.getString("node_name"),r.getObject("boot_id",UUID.class),r.getString("result"),
                                at,at==null?null:java.time.Duration.between(start,at).toMillis(),r.getString("reason"),
                                visible.allows(r.getObject("node_id",UUID.class)));
                    }).list();
            boolean restorable=actor.can("deployment-history:sync") && DeploymentConfirmation.restorable(db,actor.environment(),id).isPresent();
            return db.sql("""
                    SELECT a.generation,CASE WHEN j.payload->>'cause'='ROLLBACK' THEN CAST(p.payload->>'from' AS bigint)+1 END,
                           CASE WHEN j.payload->>'cause'='RETRY' THEN p.job_id END,
                           j.state='PARTIAL' AND j.payload->>'cause'<>'NODE_RESYNC' AND CAST(j.payload->>'release' AS uuid)=a.snapshot_id
                             AND EXISTS (
                    """ + NodeResult.OUTSTANDING + """
                             ),COALESCE(j.payload->>'mode','ALL'),j.payload->>'cause'='NODE_RESYNC',j.payload->'changes'
                      FROM operation_job j JOIN active_release a ON a.environment=j.scope
                      LEFT JOIN operation_job p ON p.job_id=j.parent_job_id AND p.scope=j.scope
                     WHERE j.job_id=:job AND j.scope=:env
                    """).param("env",actor.environment()).param("job",id)
                    .query((r,_)->{
                        boolean scheduled="SCHEDULED".equals(item.state());
                        boolean failedNode=!r.getBoolean(6) && nodes.stream().anyMatch(n->n.canViewInstance() &&
                                ("FAILED".equals(n.state()) || "UNKNOWN".equals(n.state())));
                        // 버전이 교체된 뒤에도 권한자에게 재적용할 수 없는 사유를 보여 준다.
                        boolean permitted=(scheduled || failedNode) && DeploymentAccess.permitted(db,actor,List.of(
                                tools.jackson.databind.json.JsonMapper.shared().readValue(r.getString(7),DeploymentPlan.Change[].class)));
                        boolean allowed=permitted && failedNode;
                        return new Detail(item,r.getLong(1),r.getObject(2,Long.class),r.getObject(3,UUID.class),
                                r.getBoolean(4) && allowed,allowed,scheduled && permitted,restorable,nodes,r.getString(5),r.getBoolean(6));
                    }).single();
        });
    }

    @Override public String menu() { return "deployment-history"; }
    @Override public String title() { return "설정 적용 이력"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> request,int maximum) {
        return select(actor,request,maximum,null).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("적용 ID",40,r->r.id().toString()),column("변경 대상 및 주요 내용",48,element -> element.changes()),
                column("설정 버전",16,element -> element.version()),column("적용 요청자",25,element -> element.owner()),
                column("요청일시",23,r->ListReport.time(r.requested().toInstant())),
                column("예약 시각",23,r->r.scheduled()==null?null:ListReport.time(r.scheduled().toInstant())),
                column("적용 방식",20,r->label.apply("APPLY_MODE",r.mode())),column("요청 최소 정상 노드 수",23,element -> element.minimum()),
                column("처리 사유 코드",28,element -> element.reason()),
                column("적용 결과",46,r->r.total()==0?label.apply("DEPLOY_STATE",r.state()):"완료 "+r.done()+"/"+r.total()+" · 실패 "+r.failed()+" · 대기 "+r.pending()+" · 미확인 "+r.unknown()),
                column("전체 대상",14,element -> element.total()),column("적용 완료",14,element -> element.done()),column("실패",12,element -> element.failed()),
                column("대기",12,element -> element.pending()),column("미확인",12,element -> element.unknown()),
                column("현재 적용 상태",22,r->label.apply("DEPLOY_STATE",r.state())),
                column("등록일시",23,r->ListReport.time(r.requested().toInstant())));
    }
}
