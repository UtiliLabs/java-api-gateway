package io.utililabs.jag.configuration.catalog.web;

import java.util.LinkedHashMap;
import io.utililabs.jag.configuration.catalog.CatalogExport;
import org.springframework.http.ResponseEntity;
import java.util.List;
import java.util.Map;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.configuration.MessageBook;
import io.utililabs.jag.configuration.catalog.CatalogRow;
import io.utililabs.jag.configuration.catalog.CommonCatalogService;
import io.utililabs.jag.configuration.catalog.CommonCatalogService.Result;
import io.utililabs.jag.configuration.catalog.CommonCodeQuery;
import io.utililabs.jag.configuration.catalog.CommonMessageQuery;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.RowRevision;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;

/** 공통 코드·메시지 관리 경로와, 로그인한 모두가 화면 표시에 쓰는 적용된 값의 경로다. */
@ManagementApi
public class CommonCatalogController {
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final CatalogExport exports;
    private final ManagementGuard guard;
    private final CommonCodeQuery codes;
    private final CommonMessageQuery messages;
    private final CommonCatalogService service;
    private final ActiveConfiguration active;

    CommonCatalogController(ManagementGuard guard, CommonCodeQuery codes, CommonMessageQuery messages,
                            CommonCatalogService service, ActiveConfiguration active, CatalogExport exports) {
        this.exports = exports;
        this.guard = guard;
        this.codes = codes;
        this.messages = messages;
        this.service = service;
        this.active = active;
    }

    /** 이 인스턴스에 적용된 코드와 문구다. 메뉴 권한과 관계없이 로그인하면 읽는다. DB를 다시 조회하지 않는다. */
    @GetMapping("/active-catalog")
    ActiveCatalog active() {
        return guard.signedIn(_ -> {
            var snapshot = active.current();
            var choices = new LinkedHashMap<String, List<Choice>>();
            snapshot.part(CodeBook.class).groups().forEach((group, found) -> choices.put(group, found.codes().stream()
                    .filter(value -> value.enabled()).<Choice>map(code -> new Choice(code.code(), code.name())).toList()));
            return new ActiveCatalog(snapshot.generation(), choices, snapshot.part(MessageBook.class).texts());
        });
    }

    /** 조회 조건은 목록과 같은 형식이다. 본문에는 표시 열 이름만 허용한다. */
    @PostMapping(path="/common-codes/export", produces=XLSX)
    ResponseEntity<byte[]> exportCodes(@RequestParam MultiValueMap<String, String> request, @RequestBody List<String> columns) {
        return file(true, request, columns);
    }

    /** 메시지의 전체 검색 결과를 읽기 전용 파일로 반환한다. */
    @PostMapping(path="/common-messages/export", produces=XLSX)
    ResponseEntity<byte[]> exportMessages(@RequestParam MultiValueMap<String, String> request, @RequestBody List<String> columns) {
        return file(false, request, columns);
    }

    private ResponseEntity<byte[]> file(boolean code, Map<String, List<String>> request, List<String> columns) {
        var result = exports.create(code, request, columns);
        return ResponseEntity.ok().header("Cache-Control", "no-store")
                .header("Content-Disposition", "attachment; filename=" + (code ? "codes.xlsx" : "messages.xlsx"))
                .header("X-JAG-Row-Count", Integer.toString(result.count()))
                .header("Content-Type", XLSX).body(result.data());
    }

    /** 조건에 맞는 코드 한 페이지를 돌려준다. */
    @GetMapping("/common-codes")
    CatalogPage codes(@RequestParam MultiValueMap<String, String> request) {
        return guard.readObjects("common-codes:view", scope -> new CatalogPage(codes.list(request, scope), scope.create()));
    }

    /** 업무 코드 그룹이나 새 사용자 그룹에 코드를 더한다. */
    @PostMapping("/common-codes")
    Result addCode(@RequestBody Map<String, Object> body) {
        return service.addCode(body);
    }

    /** 코드 하나를 고친다. */
    @PatchMapping("/common-codes/{group}/{code}")
    Result editCode(@PathVariable String group, @PathVariable String code,
                    @RequestHeader(name = "If-Match", required = false) String revision, @RequestBody Map<String, Object> body) {
        return service.editCode(group, code, RowRevision.parse(revision), body);
    }

    /** 조건에 맞는 메시지 한 페이지를 돌려준다. */
    @GetMapping("/common-messages")
    CatalogPage messages(@RequestParam MultiValueMap<String, String> request) {
        return guard.readObjects("common-messages:view", scope -> new CatalogPage(messages.list(request, scope), scope.create()));
    }

    /** 설정에서 골라 쓸 메시지를 더한다. */
    @PostMapping("/common-messages")
    Result addMessage(@RequestBody Map<String, Object> body) {
        return service.addMessage(body);
    }

    /** 메시지 하나를 고친다. */
    @PatchMapping("/common-messages/{id}")
    Result editMessage(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String revision,
                       @RequestBody Map<String, Object> body) {
        return service.editMessage(id, RowRevision.parse(revision), body);
    }

    /** 개별 수정 권한이 신규 등록 권한으로 확대되지 않게 목록과 함께 판정한다. */
    record CatalogPage(List<CatalogRow> items, long total, int page, int size, boolean canCreate) {
        CatalogPage(PageResult<CatalogRow> page, boolean canCreate) {
            this(page.items(), page.total(), page.page(), page.size(), canCreate);
        }
    }

    /** 지금 적용된 표시 자료다. generation이 바뀌었을 때만 화면이 다시 그린다. */
    record ActiveCatalog(long generation, Map<String, List<Choice>> codes, Map<String, String> messages) {}

    /** 선택 상자의 값 하나다. */
    record Choice(String code, String name) {}
}
