package io.utililabs.jag.configuration.workbook.web;

import io.utililabs.jag.configuration.catalog.CatalogExport;
import io.utililabs.jag.configuration.workbook.SettingsWorkbookService;
import io.utililabs.jag.shared.BoundedUpload;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.SafeFailure;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import java.util.function.Function;

/** 편집 양식의 대상 메뉴와 작업을 고정하고, 본문은 인가와 동시 작업 제한 후에만 읽는다. */
@ManagementApi
public class SettingsWorkbookController {
    // 등록된 템플릿만 서비스가 허용한다. 메뉴 ID는 행위 구분자나 임의 경로를 포함할 수 없다.
    private static final String PATH = "/{menu:[a-z][a-z0-9-]*}/workbook";
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final SettingsWorkbookService workbooks;

    SettingsWorkbookController(SettingsWorkbookService workbooks) { this.workbooks = workbooks; }

    @GetMapping(PATH)
    SettingsWorkbookService.Layout layout(@PathVariable String menu) {
        return workbooks.layout(menu);
    }

    @PostMapping(path=PATH+"/download", produces=XLSX)
    ResponseEntity<byte[]> download(@PathVariable String menu,@RequestBody String[] kind,
                                    @RequestParam MultiValueMap<String,String> query) {
        if (kind.length!=1 || !("NEW".equals(kind[0]) || "EDIT".equals(kind[0])))
            throw SafeFailure.invalid("kind","양식 종류를 확인하세요.");
        return file(workbooks.download(menu,"EDIT".equals(kind[0]),query));
    }

    @PostMapping(PATH+"/validate")
    SettingsWorkbookService.Review validate(@PathVariable String menu,HttpServletRequest request) {
        return read(menu,request,input -> workbooks.validate(menu,input));
    }

    @PostMapping(path=PATH+"/issues", produces=XLSX)
    ResponseEntity<byte[]> issues(@PathVariable String menu,HttpServletRequest request) {
        return file(read(menu,request,input -> workbooks.issues(menu,input)));
    }

    @PostMapping(PATH+"/save")
    SettingsWorkbookService.Saved save(@PathVariable String menu,HttpServletRequest request) {
        return read(menu,request,input -> workbooks.save(menu,input));
    }

    private <T> T read(String menu,HttpServletRequest request,Function<SettingsWorkbookService.Upload,T> handler) {
        // 5MiB 파일을 Base64로 전송할 때의 크기와 사유·확인값을 합친 구조 한도다.
        return workbooks.process(menu, () -> BoundedUpload.read(request,SettingsWorkbookService.Upload.class,7*1024*1024),handler);
    }

    private static ResponseEntity<byte[]> file(CatalogExport.File file) {
        return ResponseEntity.ok().header("Cache-Control","no-store")
                .header("Content-Disposition","attachment; filename=settings.xlsx")
                .header("X-JAG-Row-Count",Integer.toString(file.count()))
                .header("Content-Type",XLSX).body(file.data());
    }
}
