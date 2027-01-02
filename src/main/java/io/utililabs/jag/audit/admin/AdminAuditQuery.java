package io.utililabs.jag.audit.admin;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.shared.excel.ListReport;
import io.utililabs.jag.shared.excel.ExcelTable;
import static io.utililabs.jag.shared.excel.ListReport.column;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.PageResult;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/**
 * 작업 이력을 읽는다. 조회 기간은 필수이고 24시간을 넘을 수 없다.
 * 개인정보와 비밀은 기록할 때부터 들어 있지 않다. 삭제된 계정도 당시 행위자로 찾고 표시한다.
 */
public final class AdminAuditQuery implements ListReport<AdminAuditQuery.Row> {
    private static final String TARGET = "(e.safe_diff ->> 'target')";
    private static final ListSchema LIST = new ListSchema("-occurredAt", "e.audit_id",
            ListField.period("occurredAt", "e.occurred_at"),
            ListField.time("storedAt", "e.stored_at"),
            ListField.prefix("id", "CAST(e.audit_id AS text)"),
            ListField.external("actor"),
            ListField.exact("action", "e.action"),
            ListField.exact("targetType", "e.object_type"),
            ListField.prefix("target", TARGET),
            ListField.exact("outcome", "e.outcome"),
            ListField.exact("code", "e.error_code"),
            ListField.exact("correlation", "e.correlation_id"),
            ListField.id("deployment", "e.deployment_id").unsorted(),
            ListField.id("approval", "e.approval_id").unsorted(),
            ListField.id("job", "e.operation_job_id").unsorted(),
            ListField.text("reason", "e.reason").unsorted(),
            ListField.text("summary", "(e.safe_diff ->> 'summary')").unsorted());
    private static final String COLUMNS = """
            e.audit_id, e.occurred_at, e.stored_at, e.actor_id, e.action, e.object_type, e.outcome, e.error_code,
            e.reason, e.correlation_id, e.approval_id, e.operation_job_id, e.deployment_id, e.environment, e.safe_diff
            """;
    private final JdbcClient db;
    private final AdministratorDirectory directory;

    /** 조회 전용 접근기와 행위자 표시 이름 원천을 받는다. */
    public AdminAuditQuery(JdbcClient db, AdministratorDirectory directory) {
        this.db = db;
        this.directory = directory;
    }

    /** 현재 환경의 기록을 기간과 조건으로 찾는다. 행위자는 로그인 ID·이름·내부 식별자와 정확히 일치해야 한다. */
    public PageResult<Row> list(ManagementActor actor, Map<String, List<String>> request) {
        return select(actor,request,null);
    }

    /** 등록된 서버 목록과 동일한 권한 키를 쓴다. */
    @Override public String menu() { return "admin-audit"; }

    /** 한글 메뉴명을 보고서에 함께 표시한다. */
    @Override public String title() { return "작업 이력"; }

    /** 화면의 다운로드 사유 정책을 서버에서도 강제한다. */
    @Override public boolean reasonRequired() { return true; }

    /** 보고용 목록의 공개 열만 허용한다. */
    @Override public List<ExcelTable.Column<Row>> columns(java.util.function.BiFunction<String,String,String> label) {
        return List.of(
                column("감사 ID",42,element -> element.id()),
                column("발생일시",24,r -> ListReport.time(r.occurredAt())),
                column("행위자",25,r -> r.actor()==null ? "시스템" : r.actor()),
                column("행위",20,r -> label.apply("AUDIT_ACTION",r.action())),
                column("대상 ID",40,element -> element.target()),
                column("결과",20,r -> label.apply("AUDIT_RESULT",r.outcome())),
                column("등록일시",24,r -> ListReport.time(r.storedAt())));
    }

    /** 마스킹과 검색 조건을 동일하게 유지하고 현재 페이지 제한만 제거한다. */
    @Override public List<Row> exportRows(ManagementActor actor,Map<String,List<String>> request,int maximum) {
        return select(actor,request,maximum).items();
    }

    private PageResult<Row> select(ManagementActor actor,Map<String,List<String>> request,Integer maximum) {
        var query = LIST.read(request).and("e.environment = :env", "env", actor.environment())
                .administrator("actor", "e.actor_id", "e.occurred_at", directory);
        var page = query.pageOrExport(db, COLUMNS, "audit_event e", AdminAuditQuery::row,maximum);
        var names = directory.labels(page.items().stream().map(element -> element.actorId()).filter(Objects::nonNull)
                .collect(Collectors.<UUID>toSet()));
        return page.map(row -> row.named(names));
    }

    /** 기록 한 건을 변경 전후와 함께 읽는다. 다른 환경의 기록은 없는 것과 같게 처리한다. */
    public Row find(ManagementActor actor, UUID id) {
        var row = JdbcRows.existing(db.sql("SELECT " + COLUMNS + " FROM audit_event e WHERE e.audit_id = :id AND e.environment = :env")
                .param("id", id).param("env", actor.environment()).query(AdminAuditQuery::row).optional());
        return row.actorId() == null ? row : row.named(directory.labels(List.of(row.actorId())));
    }

    private static Row row(ResultSet r, int number) throws SQLException {
        String detail = r.getString("safe_diff");
        var safe = detail == null ? new Detail(null, null, List.of()) : JsonMapper.shared().readValue(detail, Detail.class);
        return new Row(r.getObject("audit_id", UUID.class), instant(r, "occurred_at"), instant(r, "stored_at"),
                r.getObject("actor_id", UUID.class), null, r.getString("action"), r.getString("object_type"),
                safe.target(), r.getString("outcome"), r.getString("error_code"), r.getString("reason"), safe.summary(),
                safe.changes() == null ? List.of() : safe.changes(), r.getString("correlation_id"),
                r.getObject("approval_id", UUID.class), r.getObject("operation_job_id", UUID.class),
                r.getObject("deployment_id", UUID.class), r.getString("environment"));
    }

    private static Instant instant(ResultSet r, String column) throws SQLException {
        return JdbcRows.required(r, column, OffsetDateTime.class).toInstant();
    }

    /** 기록할 때 저장한 안전한 상세다. */
    record Detail(String target, String summary, List<Change> changes) {}

    /** 바뀐 칸의 전후 값이다. 보호 칸은 이름만 있다. */
    public record Change(String field, String before, String after) {}

    /** 이력 한 건. actor가 null이면 시스템이 수행한 작업이다. */
    public record Row(UUID id, Instant occurredAt, Instant storedAt, UUID actorId, String actor, String action,
                      String targetType, String target, String outcome, String code, String reason, String summary,
                      List<Change> changes, String correlation, UUID approval, UUID job, UUID deployment,
                      String environment) {
        private Row named(Map<UUID, String> names) {
            // 계정 행이 사라져도 당시 행위자를 구별할 수 있게 내부 식별자를 대신 보여 준다.
            String label = actorId == null ? null : names.getOrDefault(actorId, actorId.toString());
            return new Row(id, occurredAt, storedAt, actorId, label, action, targetType, target, outcome, code, reason,
                    summary, changes, correlation, approval, job, deployment, environment);
        }
    }
}
