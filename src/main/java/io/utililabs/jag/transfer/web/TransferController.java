package io.utililabs.jag.transfer.web;

import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.transfer.application.TransferHistory;
import io.utililabs.jag.transfer.application.TransferImport;
import jakarta.servlet.http.HttpServletRequest;
import io.utililabs.jag.transfer.application.TransferService;
import io.utililabs.jag.transfer.manifest.TransferPackage;
import java.util.List;
import java.util.UUID;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 이관 원장 조회와 파일 접근 경로를 분리한다. 원본 환경과 소유자는 인증된 서버에서 결정한다. */
@ManagementApi
public class TransferController {
    private final TransferHistory history;
    private final TransferService service;

    private final TransferUpload upload = new TransferUpload();
    private final TransferImport importer;
    private final io.utililabs.jag.transfer.application.TransferLimits limits;

    TransferController(TransferHistory history, TransferService service, TransferImport importer,
                       io.utililabs.jag.transfer.application.TransferLimits limits) {
        this.limits = limits;
        this.importer = importer;
        this.history = history;
        this.service = service;
    }

    record Export(DeploymentEnvironment destination,List<TransferPackage.Selection> selected,boolean references) {}
    record Job(UUID id) {}
    record Download(byte[] content) {
        @Override public String toString() { return "이관 패키지"; }
    }

    @GetMapping("/config-transfer")
    PageResult<TransferHistory.Row> list(@RequestParam MultiValueMap<String,String> params) {
        return history.list(params);
    }

    @GetMapping("/config-transfer/{id}")
    TransferHistory.Row detail(@PathVariable UUID id) {
        return history.detail(id);
    }

    @GetMapping("/config-transfer/options")
    List<TransferService.Choice> choices(@RequestParam ConfigurationKind kind,@RequestParam(defaultValue="") String keyword) {
        return service.choices(kind,keyword);
    }

    @PostMapping(value="/config-transfer/inspect",consumes="application/json")
    TransferImport.Info inspect(HttpServletRequest request) {
        return limits.execute(() -> upload.read(request,importer::inspect));
    }

    @PostMapping(value="/config-transfer/validate",consumes="application/json")
    TransferImport.Review validate(HttpServletRequest request) {
        return limits.execute(() -> upload.read(request,importer::validate));
    }

    @PostMapping(value="/config-transfer/import",consumes="application/json")
    TransferImport.Receipt save(HttpServletRequest request) {
        return limits.execute(() -> upload.read(request,importer::save));
    }

    @PostMapping("/config-transfer/export")
    Job create(@RequestBody Export body) {
        return new Job(service.export(body.destination(),body.selected(),body.references()));
    }

    @PostMapping("/config-transfer/{id}/download")
    Download download(@PathVariable UUID id) {
        return new Download(service.download(id));
    }
}
