package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.AssignedRelease;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.ExcelTable;
import io.utililabs.jag.shared.excel.ListReport;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.simple.JdbcClient;
import static io.utililabs.jag.shared.excel.ListReport.column;

/** 인스턴스의 보고값과 해당 기동이 적재해야 할 운영 설정을 대조한다. 이력의 마지막 성공 건을 현재 상태로 사용하지 않는다. */
public final class InstanceStatusQuery implements ListReport<InstanceStatusQuery.Row> {
    private static final String VIEW="instances:view";
    private static final String SOURCE="""
            (SELECT n.node_id AS object_id,n.tx_code,n.gid_code,n.gid_format,n.gid_revision,n.gid_applied,n.node_name,n.boot_id,n.software_version,n.environment,
                    host(n.advertised_ip) AS address,n.service_port,n.management_port,n.state,n.ready,n.drain_state,
                    n.applied_generation,n.last_sync_success_at,n.heartbeat_at,n.last_sync_attempt_at,
                    n.boot_id IS NOT NULL AND COALESCE(n.lease_until>statement_timestamp(),false) AS alive,
                    n.applied_snapshot_id=assigned.snapshot_id AND n.applied_generation=assigned.generation
                        AND actual.manifest_hash=target.manifest_hash AND n.last_sync_success_at IS NOT NULL AS aligned,
                    assigned.snapshot_id,assigned.generation,encode(target.manifest_hash,'hex') AS digest,
                    encode(actual.manifest_hash,'hex') AS actual_digest,a.generation AS active_generation
               FROM node_instance n JOIN active_release a ON a.environment=n.environment
            """ + AssignedRelease.JOIN + """
               JOIN release_snapshot target ON target.snapshot_id=assigned.snapshot_id AND target.environment=n.environment
               LEFT JOIN release_snapshot actual ON actual.snapshot_id=n.applied_snapshot_id AND actual.environment=n.environment
              WHERE n.environment=:env) o
            """;
    private static final String MATCH="""
            CASE WHEN o.service_port IS NULL THEN 'NONE' WHEN NOT o.alive OR o.applied_generation IS NULL THEN 'UNKNOWN'
                 WHEN o.aligned THEN 'MATCH' ELSE 'MISMATCH' END
            """;
    private static final String MANAGED="CASE WHEN o.state='EXCLUDED' THEN 'N' ELSE 'Y' END";
    private static final String STATE="""
            CASE WHEN NOT o.alive OR o.state='OFFLINE' THEN 'FAULT'
                 WHEN o.service_port IS NOT NULL AND (o.state='DRAINING' OR o.drain_state IS NOT NULL) THEN 'MAINTENANCE'
                 WHEN o.aligned IS NOT TRUE OR o.state='STARTING' THEN 'SYNC_WAIT'
                 WHEN o.ready AND o.state='READY' THEN 'NORMAL' ELSE 'FAULT' END
            """;
    private static final String ROLE="""
            CASE WHEN o.service_port IS NULL THEN 'ADMIN' WHEN o.management_port IS NULL THEN 'GATEWAY'
                 ELSE 'COMBINED' END
            """;
    private static final ListSchema SCHEMA=new ListSchema("name","o.object_id",
            ListField.text("name","o.node_name"),ListField.text("address","o.address"),
            ListField.exact("managed",MANAGED),ListField.exact("state",STATE),ListField.text("generation","CAST(o.applied_generation AS text)"),
            ListField.exact("match",MATCH),ListField.exact("role",ROLE),ListField.exact("environment","o.environment"),
            ListField.order("target","o.generation"),ListField.time("heartbeat","o.heartbeat_at"));
    private static final String COLUMNS="o.*,"+STATE+" AS health,"+MATCH+" AS alignment,"+ROLE+" AS role";
    private final ManagementGuard guard;
    private final JdbcClient db;

    /** 목록·상세·보고서에서 같은 노드 범위를 사용한다. */
    public InstanceStatusQuery(ManagementGuard guard,JdbcClient db) {
        this.guard=guard;
        this.db=db;
    }

    /** 목표는 순차 배정을 포함한다. operating은 환경의 운영 세대다. */
    public record Row(String name,String address,String state,String match,String role,String environment,
                      Long generation,long target,long operating,OffsetDateTime heartbeat,OffsetDateTime applied,
                      String software,Integer servicePort,Integer managementPort,boolean managed) {}
    /** 실행 근거로 사용자가 본 기동과 운영 설정을 고정한다. */
    public record Evidence(UUID boot,long generation,String digest,Long observed,String observedDigest) {}
    /** 현재 기동과 구별해 표시할 실제 배정 당시의 작업 번호·기동·목표 세대·요청 시각이다. */
    public record Application(UUID job,UUID boot,Long generation,OffsetDateTime requested) {}
    /** 적용 상태와 조치 가능 여부는 해당 노드의 최신 자료로 계산한다. */
    public record Detail(Row row,Evidence evidence,boolean allowed,boolean resyncAllowed,String blocked,UUID lastJob,String lastState,String membershipBlock,Application application,List<Domain> domains,GidSettings gid) {}
    /** 관리자가 저장한 발급 규격과 현재 기동의 보고 여부다. */
    public record GidSettings(String transactionCode,String code,String format,long revision,boolean applied) {}
    /** 현재 운영본이 있고 해당 메뉴 전체를 확인·동기화할 수 있는 기능이다. */
    public record Domain(String menu,String name) {}

    private List<Domain> domains(ManagementActor actor,Status s) {
        if (!"MATCH".equals(s.row().match())) return List.of();
        return db.sql("""
                SELECT m.route_key,m.display_name FROM admin_menu m
                 WHERE m.enabled AND EXISTS (
                     SELECT 1 FROM node_cache_state c WHERE c.node_id=:node AND c.boot_id=:boot
                       AND c.domain_code=m.route_key AND c.applied_generation IS NOT NULL)
                 ORDER BY m.sort_order,m.menu_code
                """).param("node",s.id()).param("boot",s.evidence().boot())
                .query((r,_)->new Domain(r.getString(1),r.getString(2))).list().stream()
                .filter(d->actor.scope(d.menu()+":view").allows(null) && actor.scope(d.menu()+":sync").allows(null))
                .toList();
    }

    private record Status(UUID id,Row row,Evidence evidence,boolean alive,GidSettings gid) {}

    /** 설정 적용에 필요한 운영 상태와 관측 시각만 노출한다. */
    public PageResult<Row> list(Map<String,List<String>> parameters) {
        return guard.readScoped(VIEW,actor->select(actor,parameters,null));
    }

    private PageResult<Row> select(ManagementActor actor,Map<String,List<String>> params,Integer limit) {
        var query=actor.scope(VIEW).filterConfiguration(SCHEMA.read(params).bind("env",actor.environment()));
        if (!params.getOrDefault("managed",List.of()).contains("N")) query.and("o.state<>:excluded","excluded","EXCLUDED");
        return query.pageOrExport(db,COLUMNS,SOURCE,(r,_)->status(r).row(),limit);
    }

    /** 운영 권한이 없는 경우 안내만 제공하고 작업을 노출하지 않는다. */
    public Detail detail(String name) {
        return guard.readScoped(VIEW,actor->{
            var status=lookup(actor,name);
            boolean allowed=actor.scope("instances:operate").allows(status.id());
            var result=db.sql("""
                    SELECT j.job_id,j.state FROM operation_job j
                     WHERE j.kind='SYNC' AND j.scope=:env AND j.payload->>'cause'='NODE_RESYNC'
                       AND (j.owner=:actor OR :history)
                       AND EXISTS (SELECT 1 FROM node_deployment_status s WHERE s.job_id=j.job_id
                                   AND s.node_id=:node AND s.boot_id=:boot)
                     ORDER BY j.created_at DESC,j.job_id DESC LIMIT 1
                    """).param("env",actor.environment()).param("actor",actor.userId())
                    .param("history",actor.can("deployment-history:view")).param("node",status.id())
                    .param("boot",status.evidence().boot(),java.sql.Types.OTHER)
                    .query((r,_)->Map.entry(JdbcRows.required(r, 1, UUID.class),r.getString(2))).optional();
            boolean resync = actor.scope("instances:resync").allows(status.id());
            return new Detail(status.row(),status.evidence(),allowed,resync,resync ? blocked(actor,status) : null,
                    JdbcRows.nullable(result.map(entry->entry.getKey())),result.map(value -> value.getValue()).orElse(null),allowed?membershipBlock(status):null,
                    actor.can("deployment-history:view")?latest(actor.environment(),status.id()):null,resync?domains(actor,status):List.of(),status.gid());
        });
    }

    private Application latest(String environment,UUID node) {
        // 노드 ID는 재기동 뒤에도 유지된다. 현재 기동으로 필터링하면 교체 직전의 실패 근거가 사라진다.
        var application=db.sql("""
                SELECT s.job_id,s.boot_id,s.target_generation,s.requested_at
                  FROM node_deployment_status s JOIN operation_job j ON j.job_id=s.job_id
                 WHERE s.node_id=:node AND j.scope=:env AND j.kind='SYNC'
                 ORDER BY s.requested_at DESC,s.job_id DESC LIMIT 1
                """).param("node",node).param("env",environment)
                .query((r,_)->new Application(r.getObject(1,UUID.class),r.getObject(2,UUID.class),
                        r.getObject(3,Long.class),r.getObject(4,OffsetDateTime.class))).optional();
        return application.isPresent()?application.get():null;
    }

    private Status lookup(ManagementActor actor,String name) {
        var found=JdbcRows.existing(db.sql("SELECT "+COLUMNS+" FROM "+SOURCE+" WHERE o.node_name=:name")
                .param("name",name).param("env",actor.environment()).query((r,_)->status(r)).optional()
                .filter(s->actor.scope(VIEW).allows(s.id())));
        actor.requireObject(VIEW,found.id());
        return found;
    }

    private static Status status(java.sql.ResultSet r) throws java.sql.SQLException {
        var row=new Row(r.getString("node_name"),r.getString("address"),r.getString("health"),
                r.getString("alignment"),r.getString("role"),r.getString("environment"),
                r.getObject("applied_generation",Long.class),r.getLong("generation"),r.getLong("active_generation"),
                r.getObject("heartbeat_at",OffsetDateTime.class),r.getObject("last_sync_success_at",OffsetDateTime.class),
                r.getString("software_version"),r.getObject("service_port",Integer.class),r.getObject("management_port",Integer.class),!"EXCLUDED".equals(r.getString("state")));
        return new Status(r.getObject("object_id",UUID.class),row,new Evidence(r.getObject("boot_id",UUID.class),
                row.target(),r.getString("digest"),row.generation(),r.getString("actual_digest")),r.getBoolean("alive"),
                new GidSettings(r.getString("tx_code"),r.getString("gid_code"),r.getString("gid_format"),r.getLong("gid_revision"),
                        r.getBoolean("alive") && r.getLong("gid_applied")==r.getLong("gid_revision")));
    }

    private String membershipBlock(Status s) {
        if (s.alive()) return "연결이 살아 있는 서버는 관리 대상에서 제외할 수 없습니다.";
        if (!s.row().managed()) return null;
        boolean busy=db.sql("""
                SELECT EXISTS (SELECT 1 FROM operation_job j
                   WHERE j.scope=:env AND (
                    (j.kind='SYNC' AND j.state='SCHEDULED' AND EXISTS (
                        SELECT 1 FROM jsonb_array_elements(j.payload->'evidence'->'evidence'->'targets') t
                         WHERE t->>'name'=:name))
                    OR (j.state IN ('RUNNING','PENDING','SCHEDULED') AND j.node_id=:node)
                    OR (j.kind='SYNC' AND (j.state IN ('PENDING','RUNNING') OR
                        (j.state='PARTIAL' AND j.payload->>'cause'<>'NODE_RESYNC' AND EXISTS (
                            SELECT 1 FROM active_release a WHERE a.environment=j.scope
                               AND a.snapshot_id=CAST(j.payload->>'release' AS uuid))
                        ))
                         AND EXISTS (SELECT 1 FROM node_deployment_status s WHERE s.job_id=j.job_id
                              AND s.node_id=:node AND s.status<>'SUCCESS' AND
                """ + io.utililabs.jag.configuration.AssignedRelease.NOT_DELEGATED + """
                         ))))
                """).param("env",s.row().environment()).param("name",s.row().name()).param("node",s.id())
                .query(Boolean.class).single();
        return busy?"이 서버에 남은 예약·진행 작업 또는 미확인 적용을 먼저 정리하세요.":null;
    }

    /** 환경을 잠근 후 같은 기동의 마지막 관측과 관리 상태를 다시 확인한다. */
    UUID requireMembership(ManagementActor actor,String name,InstanceMembership.Command command) {
        var node=JdbcRows.existing(db.sql("SELECT node_id FROM node_instance WHERE environment=:env AND node_name=:name FOR UPDATE")
                .param("env",actor.environment()).param("name",name).query(UUID.class).optional());
        actor.requireObject("instances:operate",node);
        var status=lookup(actor,name);
        if (!node.equals(status.id()) || status.row().managed()==command.managed()
                || !Objects.equals(status.evidence().boot(),command.boot())
                || !Objects.equals(status.row().heartbeat()==null?null:status.row().heartbeat().toInstant(),command.heartbeat()))
            throw SafeFailure.conflict();
        var reason=membershipBlock(status);
        if (reason!=null) throw SafeFailure.conflict("INSTANCE.MEMBERSHIP_BLOCKED",reason);
        return node;
    }

    private String blocked(ManagementActor actor,Status s) {
        if (!s.row().managed()) return "관리 대상에서 제외된 서버입니다.";
        if (s.row().servicePort()==null) return "관리 전용 인스턴스에는 업무 설정 재적재가 필요하지 않습니다.";
        if (!s.alive()) return "연결을 복구하고 기동 상태를 다시 확인하세요.";
        if (s.row().target()!=s.row().operating() || RollingDeployment.unfinished(db,actor.environment()))
            return "순차 적용 이력에서 미확인 인스턴스를 복구하세요.";
        if (s.row().generation()!=null && s.row().generation()>s.row().target()) return "DB 복구 상태를 먼저 확인하세요.";
        return null;
    }

    /** 운영 세대를 잠근 트랜잭션에서만 사용한다. 기동을 잠근 뒤 변경된 관측값은 다시 확인한다. */
    UUID requireTarget(ManagementActor actor,String name,Evidence expected,String menu) {
        var node=JdbcRows.existing(db.sql("SELECT node_id FROM node_instance WHERE environment=:env AND node_name=:name FOR SHARE")
                .param("env",actor.environment()).param("name",name).query(UUID.class).optional());
        actor.requireObject("instances:resync",node);
        var status=lookup(actor,name);
        if (!status.id().equals(node) || !status.evidence().equals(expected)) throw SafeFailure.conflict();
        if (menu!=null && domains(actor,status).stream().noneMatch(d->d.menu().equals(menu)))
            throw SafeFailure.conflict("CONFIG.DOMAIN_CHANGED","기능별 권한과 운영 세대를 다시 확인하세요.");
        var reason=blocked(actor,status);
        if (reason!=null) throw SafeFailure.conflict("CONFIG.RESYNC_BLOCKED",reason);
        return node;
    }

    @Override public String menu() { return "instances"; }
    @Override public String title() { return "인스턴스 관리"; }
    @Override public boolean reasonRequired() { return false; }
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> params,int maximum) {
        return select(actor,params,maximum).items();
    }
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("인스턴스 ID",24,element -> element.name()),column("관리 대상",16,r->label.apply("USE_YN",r.managed()?"Y":"N")),column("서버 주소",38,element -> element.address()),
                column("운영 상태",17,r->label.apply("NODE_STATE",r.state())),column("설정 버전",16,r->"ADMIN".equals(r.role())?null:r.generation()),
                column("목표 버전",16,r->"ADMIN".equals(r.role())?null:r.target()),column("환경 운영 버전",19,element -> element.operating()),
                column("설정 일치",16,r->label.apply("NODE_MATCH",r.match())),
                column("실행 역할",23,r->label.apply("NODE_ROLE",r.role())),
                column("운영 모드",16,r->label.apply("ENV",r.environment())),
                column("업무 포트",14,element -> element.servicePort()),column("관리 포트",14,element -> element.managementPort()),
                column("소프트웨어 버전",24,element -> element.software()),
                column("상태 보고일시",24,r->r.heartbeat()==null?null:ListReport.time(r.heartbeat().toInstant())),
                column("설정 적용일시",24,r->r.applied()==null?null:ListReport.time(r.applied().toInstant())));
    }
}
