package io.utililabs.jag.admin.report;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.ExcelTable;
import io.utililabs.jag.shared.excel.ListReport;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/** 목록의 필터와 표시 열 순서로 완성본을 만들고, 재인가와 성공 감사 커밋 후에만 반환한다. */
public final class ListReportService {
    private final Map<String,ListReport<?>> sources;
    private final ManagementGuard guard;
    private final AdministrationAudit audit;
    private final ActiveConfiguration active;

    /** 같은 메뉴에 중복 등록된 조회기가 있으면 시작을 거절한다. */
    public ListReportService(List<ListReport<?>> sources, ManagementGuard guard, AdministrationAudit audit, ActiveConfiguration active) {
        this.sources = sources.stream().collect(Collectors.toUnmodifiableMap(value -> value.reportId(), r -> r));
        this.guard=guard;
        this.audit=audit;
        this.active=active;
    }

    /** 값·원문·행 ID를 클라이언트에서 받지 않는다. */
    public record Request(List<String> columns,String reason) {}
    /** 실제 내려받는 자료의 행 수다. 머리글과 안내는 포함하지 않는다. */
    public record File(byte[] bytes,int count) {}
    private record Result(UUID session, Map<String,ObjectAccess> scopes, File file, String reason) {}

    /** 공통 가드의 사용자별·서버별 동시 한도 내에서만 파일을 생성한다. */
    public File download(String reportId, Map<String,List<String>> query, Request request) {
        var source = sources.get(reportId);
        if (source==null) throw SafeFailure.missing();
        var menu=source.menu();
        var report = guard.<Result>report(menu, actor -> {
            var reason = request.reason()==null ? "" : request.reason().strip();
            if (reason.length()>500 || reason.chars().anyMatch(Character::isISOControl)
                    || source.reasonRequired() && reason.isEmpty())
                throw SafeFailure.invalid("reason","내려받기 사유를 제어 문자 없이 1~500자로 입력하세요.");
            var file = create(source,actor,query,request.columns());
            return new Result(actor.sessionId(),actor.scopes(),file,reason.isEmpty()?null:reason);
        });
        return guard.changeObject(menu+":export",actor -> {
            if (!actor.sessionId().equals(report.session) || !actor.scopes().equals(report.scopes)) throw SafeFailure.forbidden();
            source.authorize(actor);
            audit.record(actor,AuditEntry.of(AuditAction.EXPORT,menu,null,reportId).reason(report.reason)
                    .summary("검색 결과 "+report.file.count()+"건 내려받기"));
            return report.file;
        });
    }

    private <T> File create(ListReport<T> source, ManagementActor actor, Map<String,List<String>> query, List<String> fields) {
        source.authorize(actor);
        var book = active.current().part(CodeBook.class);
        var allowed = source.columns(book::name).stream().collect(Collectors.toMap(value -> value.title(),c -> c));
        if (fields==null || fields.isEmpty() || fields.size()>allowed.size()
                || fields.stream().distinct().count()!=fields.size() || !allowed.keySet().containsAll(fields))
            throw SafeFailure.invalid("columns","표시할 열과 중복 여부를 확인하세요.");
        int limit = Integer.parseInt(book.name("EXCEL_POLICY","LIST_ROWS"));
        int size = Integer.parseInt(book.name("EXCEL_POLICY","EXPORT_MIB"))*1024*1024;
        var rows = source.exportRows(actor,query,limit);
        if (rows.isEmpty()) throw SafeFailure.invalid("query","내려받을 결과가 없습니다. 목록을 다시 조회하세요.");
        var detail = new ExcelTable.SheetData<>(source.title(), fields.stream().map(allowed::get).toList(), rows,1);
        var guide = new ExcelTable.SheetData<>("조회 정보",List.<ExcelTable.Column<List<String>>>of(
                new ExcelTable.Column<List<String>>("항목",25,value -> value.getFirst()),
                new ExcelTable.Column<List<String>>("내용",68,value -> value.getLast())),List.of(
                        List.of("메뉴",source.title()), List.of("생성 시각(KST)",ListReport.time(Instant.now())),
                        List.of("내려받은 계정",actor.login()),List.of("환경",actor.environment()),
                        List.of("대상", "검색에 일치하는 전체 "+rows.size()+"건 · 인가된 표시 열"),
                        List.of("용도","조회 및 보고용입니다. 설정 업로드에 사용할 수 없습니다.")),1);
        return new File(ExcelTable.workbook(List.<ExcelTable.SheetData<?>>of(detail,guide),size),rows.size());
    }
}
