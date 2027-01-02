package io.utililabs.jag.adapter.management.web;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.management.AdapterManagementQuery;
import io.utililabs.jag.adapter.management.AdapterManagementService;
import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.RowRevision;
import java.util.List;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 설정 변경과 연결 제어를 분리한다. 이 API는 적용 작업을 접수하고 완료로 응답하지 않는다. */
@ManagementApi
public class AdapterManagementController {
    private final AdapterManagementQuery query;
    private final AdapterManagementService service;

    AdapterManagementController(AdapterManagementQuery query, AdapterManagementService service) {
        this.query = query;
        this.service = service;
    }

    record Save(AdapterDocument document, AdapterManagementService.Checked validation, String reason) {}
    record Check(AdapterDocument document, Long revision) {}

    @PostMapping("/adapters/{code}/validate")
    AdapterManagementService.Checked check(@PathVariable String code,@RequestBody Check body) {
        return service.check(code,body.revision(),body.document());
    }
    record Retire(Long generation, String reason) {}

    @GetMapping("/dashboard/channels")
    List<AdapterManagementService.DashboardChannel> dashboardChannels() {
        return service.dashboardChannels();
    }

    @GetMapping("/adapters")
    PageResult<AdapterManagementQuery.Row> list(@RequestParam MultiValueMap<String,String> params) {
        return query.list(params);
    }

    @GetMapping("/adapters/options/trace-items")
    List<AdapterManagementService.TraceOption> traceOptions() {
        return service.traceOptions();
    }

    @GetMapping("/adapters/options/connectors")
    List<AdapterManagementQuery.Connector> connectors() {
        return query.connectors();
    }

    @GetMapping("/adapters/{code}")
    AdapterManagementService.Detail read(@PathVariable String code) {
        return service.read(code);
    }

    @PostMapping("/adapters/{code}")
    ConfigurationAuthority.Receipt create(@PathVariable String code,@RequestBody Save body) {
        return service.save(code,null,body.document(),body.validation(),body.reason());
    }

    @PatchMapping("/adapters/{code}")
    ConfigurationAuthority.Receipt edit(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                        @RequestBody Save body) {
        return service.save(code,RowRevision.parse(revision),body.document(),body.validation(),body.reason());
    }

    @DeleteMapping("/adapters/{code}")
    ConfigurationAuthority.Receipt retire(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                          @RequestBody Retire body) {
        return service.retire(code,RowRevision.parse(revision),body.generation(),body.reason());
    }
}
