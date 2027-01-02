package io.utililabs.jag.operations.control;

import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.ExcelTable;
import io.utililabs.jag.shared.excel.ListReport;
import java.util.function.BiFunction;
import java.time.OffsetDateTime;
import static io.utililabs.jag.shared.excel.ListReport.column;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 목록과 편집용 내려받기에 동일한 검색·대상 권한을 적용한다. 대상 하나라도 보이지 않으면 묶음 전체를 숨긴다. */
final class ServiceControlQuery implements ListReport<ServiceControlQuery.Row> {
    private static final ListSchema FILTERS=new ListSchema("-start","g.control_group_id",
            ListField.text("id","CAST(g.control_group_id AS text)"),ListField.text("target","g.targets"),
            ListField.exact("type","g.control_type"),ListField.exact("state","g.state"),
            ListField.time("start","g.start_at"),ListField.time("end","g.end_at"),
            ListField.time("updatedAt","g.updated_at"),ListField.text("updatedBy","g.updated_by"),
            ListField.time("createdAt","g.created_at"),ListField.text("createdBy","g.login_id"));
    static final String GROUPS="""
            (SELECT batch.*,last_change.updated_at,last_change.updated_by FROM (
             SELECT o.control_group_id,o.start_at,o.end_at,min(o.created_at) created_at,u.login_id,
                    CASE WHEN o.state='ACTIVE' THEN 'RUNNING' ELSE o.state END state,
                    CASE WHEN o.mode='PLANNED' THEN 'MAINTENANCE' ELSE 'BLOCK' END control_type,
                    string_agg(CASE WHEN o.target_kind='ALL' THEN '전체 Gateway'
                               ELSE concat_ws(' ',coalesce(c.object_code,CAST(o.target_id AS text)),o.channel_key,o.endpoint_id)
                               END,', ' ORDER BY o.override_id) targets
               FROM operational_override o
               JOIN admin_user u ON u.user_id=o.created_by
               LEFT JOIN config_object c ON c.environment=o.environment AND c.object_id=o.target_id
              WHERE o.environment=:env AND o.state<>'DELETED' AND (NOT :drafts OR o.state='DRAFT')
              GROUP BY o.control_group_id,o.start_at,o.end_at,u.login_id,o.state,o.mode
             HAVING bool_and((CASE WHEN o.target_kind='ALL' THEN :global
                         WHEN o.target_kind='API' THEN :apis <> (o.target_id=ANY(:apiIds))
                         ELSE :adapters <> (o.target_id=ANY(:adapterIds)) END)
                     AND (o.state<>'DRAFT' OR CASE WHEN o.target_kind='ALL' THEN :editAll
                         ELSE :edit <> (o.target_id=ANY(:editIds)) END))) batch
             LEFT JOIN LATERAL (
                 SELECT e.occurred_at updated_at,a.login_id updated_by
                 FROM audit_event e LEFT JOIN admin_user a ON a.user_id=e.actor_id
                 WHERE e.environment=:env AND e.object_type='service-controls' AND e.object_id=batch.control_group_id
                   AND e.action IN ('SAVE','OPERATE') AND e.outcome='SUCCESS'
                 ORDER BY e.occurred_at DESC,e.audit_id DESC LIMIT 1
             ) last_change ON TRUE) g
            """;
    private final ManagementGuard guard;
    private final JdbcClient db;

    ServiceControlQuery(ManagementGuard guard,JdbcClient db) {
        this.guard=guard;
        this.db=db;
    }

    /** 화면의 날짜와 등록 시각은 절대 시각을 전달하고 표시 시간대는 공통 포맷터가 결정한다. */
    record Row(UUID id,String target,String type,String state,OffsetDateTime start,OffsetDateTime end,
               String createdBy,OffsetDateTime createdAt,String updatedBy,OffsetDateTime updatedAt) {}

    PageResult<Row> list(Map<String,List<String>> filters) {
        return guard.readScoped("service-controls:view",actor->select(actor,actor.scope("service-controls:view"),filters,null));
    }

    private PageResult<Row> select(ManagementActor actor,ObjectAccess access,Map<String,List<String>> filters,Integer limit) {
        return filtered(actor,access,filters,false)
                .<Row>pageOrExport(db,"g.*",GROUPS,(rs,_)->new Row(
                        rs.getObject("control_group_id",UUID.class),rs.getString("targets"),
                        rs.getString("control_type"),rs.getString("state"),
                        rs.getObject("start_at",OffsetDateTime.class),rs.getObject("end_at",OffsetDateTime.class),
                        rs.getString("login_id"),rs.getObject("created_at",OffsetDateTime.class),
                        rs.getString("updated_by"),rs.getObject("updated_at",OffsetDateTime.class)),limit);
    }

    /** 보고서에는 응답 본문과 사유를 포함하지 않는다. */
    @Override public String menu() { return "service-controls"; }
    @Override public String title() { return "서비스 통제 관리"; }
    @Override public boolean reasonRequired() { return false; }

    /** 조회와 내려받기를 모두 허용한 범위만 전송한다. */
    @Override public void authorize(ManagementActor actor) {
        ObjectActions.download(actor,menu(),false,false);
    }

    /** 페이지 구분 없이 검색에 일치하는 묶음을 읽고 상한 초과 시 거절한다. */
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> filters,int maximum) {
        return select(actor,ObjectActions.download(actor,menu(),false,false).view(),filters,maximum).items();
    }

    /** 보고용 열은 화면에서 선택한 순서를 유지하고 등록·수정 시각은 한국 시간으로 맞춘다. */
    @Override public List<ExcelTable.Column<Row>> columns(BiFunction<String,String,String> label) {
        return List.of(column("통제 ID",40,r->r.id()),column("대상",54,r->r.target()),
                column("유형",18,r->label.apply("CONTROL_TYPE",r.type())),
                column("시작일시",24,r->time(r.start())),column("종료일시",24,r->time(r.end())),
                column("상태",16,r->label.apply("CONTROL_STATE",r.state())),
                column("등록자",24,r->r.createdBy()),column("등록일시",24,r->time(r.createdAt())),
                column("수정자",24,r->r.updatedBy()),column("수정일시",24,r->time(r.updatedAt())));
    }

    private static String time(OffsetDateTime value) {
        return value==null?null:ListReport.time(value.toInstant());
    }

    static ListQuery filtered(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> filters,boolean drafts) {
        var apis=scope.intersect(actor.scope("apis:view"));
        var adapters=scope.intersect(actor.scope("adapters:view"));
        var edit=actor.scope("service-controls:edit");
        return FILTERS.read(filters).bind("env",actor.environment()).bind("drafts",drafts)
                .bind("global",scope.allows(null)).bind("editAll",edit.allows(null))
                .bind("edit",edit.all()).bind("editIds",edit.exceptions().toArray(UUID[]::new))
                .bind("apis",apis.all()).bind("apiIds",apis.exceptions().toArray(UUID[]::new))
                .bind("adapters",adapters.all()).bind("adapterIds",adapters.exceptions().toArray(UUID[]::new));
    }
}
