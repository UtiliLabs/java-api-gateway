package io.utililabs.jag.configuration.catalog;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.ObjectActions;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.excel.ExcelTable;
import io.utililabs.jag.shared.excel.ExcelTable.Column;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** 공통 코드·메시지 화면의 검색 조건과 열 순서만 받는다. 행과 권한은 서버에서 다시 읽는다. */
public final class CatalogExport {
    private static final DateTimeFormatter KST = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss")
            .withZone(ZoneId.of("Asia/Seoul"));
    private static final Map<String, Column<CatalogRow>> FIELDS = List.<Column<CatalogRow>>of(
            new Column<>("식별 코드", 40, row -> row.id()),
            new Column<>("그룹", 28, row -> row.group()),
            new Column<>("이름", 34, row -> row.name()),
            new Column<>("표시 내용", 80, row -> row.text()),
            new Column<>("사용 여부", 14, r -> r.enabled() ? "사용" : "미사용"),
            new Column<>("적용 상태", 16, r -> r.applied() ? "적용 완료" : "적용 대기"),
            new Column<>("참조 수", 12, row -> row.references()),
            new Column<>("수정자", 22, row -> row.updatedBy()),
            new Column<>("수정일시", 24, r -> date(r.updatedAt())),
            new Column<>("등록자", 22, row -> row.createdBy()),
            new Column<>("등록일시", 24, r -> date(r.createdAt())))
            .stream().collect(Collectors.toUnmodifiableMap(column -> column.title(), Function.identity()));

    private final ManagementGuard guard;
    private final AdministrationAudit audit;
    private final ActiveConfiguration active;
    private final CommonCodeQuery codes;
    private final CommonMessageQuery messages;

    /** 관리 노드의 공통 가드와 기존 조회기를 공유한다. */
    public CatalogExport(ManagementGuard guard, AdministrationAudit audit, ActiveConfiguration active,
                         CommonCodeQuery codes, CommonMessageQuery messages) {
        this.guard = guard;
        this.audit = audit;
        this.active = active;
        this.codes = codes;
        this.messages = messages;
    }

    /** 파일과 실제 포함된 행 수다. */
    public record File(byte[] data, int count) {}
    private record Prepared(File file, ObjectActions scope) {}

    /** 조회 전후와 감사 기록 직전에 권한 범위를 대조한다. 감사 커밋에 실패하면 전송하지 않는다. */
    public File create(boolean code, Map<String, List<String>> filters, List<String> columns) {
        String menu = code ? "common-codes" : "common-messages";
        var result = guard.<Prepared>download(menu, false, false, scope -> {
            if (columns == null || columns.isEmpty() || columns.size() > FIELDS.size()
                    || columns.stream().anyMatch(k -> k == null || !FIELDS.containsKey(k))
                    || columns.stream().distinct().count() != columns.size()) {
                throw SafeFailure.invalid("columns", "내려받을 목록 열을 확인하세요.");
            }
            var book = active.current().part(CodeBook.class);
            int limit = Integer.parseInt(book.name("EXCEL_POLICY", "LIST_ROWS"));
            int bytes = Integer.parseInt(book.name("EXCEL_POLICY", "EXPORT_MIB")) * 1024 * 1024;
            var rows = code ? codes.export(filters, scope, limit) : messages.export(filters, scope, limit);
            var data = ExcelTable.write(code ? "공통 코드" : "공통 메시지",
                    columns.stream().map(FIELDS::get).toList(), rows, bytes);
            return new Prepared(new File(data, rows.size()), scope);
        });
        return guard.changeObject(menu + ":export", actor -> {
            if (!result.scope.equals(ObjectActions.download(actor, menu, false, false))) throw SafeFailure.forbidden();
            audit.record(actor, AuditEntry.of(AuditAction.EXPORT, menu, null, menu)
                    .summary("목록 엑셀 " + result.file.count + "건"));
            return result.file;
        });
    }

    private static String date(OffsetDateTime at) { return at == null ? null : KST.format(at); }
}
