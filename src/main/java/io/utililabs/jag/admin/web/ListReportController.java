package io.utililabs.jag.admin.web;

import io.utililabs.jag.admin.report.ListReportService;
import io.utililabs.jag.shared.ManagementApi;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 보고서 종류는 서버에 등록된 업무 메뉴 ID로만 선택한다. */
@ManagementApi
public class ListReportController {
    private static final String TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final ListReportService reports;

    ListReportController(ListReportService reports) { this.reports=reports; }

    @PostMapping(path="/reports/{menu}",produces=TYPE)
    ResponseEntity<byte[]> report(@PathVariable String menu,@RequestParam MultiValueMap<String,String> query,
                                   @RequestBody ListReportService.Request request) {
        var result = reports.download(menu,query,request);
        return ResponseEntity.ok().header("Content-Disposition","attachment; filename=report.xlsx")
                .header("Cache-Control","no-store").header("Content-Type",TYPE)
                .header("X-JAG-Row-Count",Integer.toString(result.count())).body(result.bytes());
    }
}
