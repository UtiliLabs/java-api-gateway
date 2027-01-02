package io.utililabs.jag.policy.extraction.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.GidOrderDocument;
import io.utililabs.jag.policy.ValueSample;
import io.utililabs.jag.policy.extraction.management.GidOrderManagement;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.web.bind.annotation.*;

/** 환경 공통 GID 순서를 값 추출 권한으로 관리한다. 환경과 객체 코드는 서버가 확정한다. */
@ManagementApi
public class GidOrderController {
    private final GidOrderManagement service;

    GidOrderController(GidOrderManagement service) { this.service=service; }

    record Input(Long revision,GidOrderDocument document,ConfigurationBatch.Evidence evidence,String reason,boolean immediate) {
        ConfigurationChange<@NonNull GidOrderDocument> change() {
            if (document==null) throw SafeFailure.invalid("document","GID 순서를 확인하세요.");
            return new ConfigurationChange<>(GidOrderDocument.TYPE,TraceBinding.DEFAULT_ORDER,revision,document,null);
        }
    }

    @GetMapping("/gid-order")
    GidOrderManagement.Detail detail() { return service.detail(); }

    record Trial(Input item,ValueSample sample) {}

    @PostMapping("/gid-order/sample")
    ValueSample.Result sample(@RequestBody Trial trial) {
        if (trial.item()==null) throw SafeFailure.invalid("item","시험할 후보 설정을 확인하세요.");
        return service.sample(trial.item().change(),trial.sample());
    }

    @PostMapping("/gid-order/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) { return service.validate(input.change()); }

    @PostMapping("/gid-order")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        return service.save(input.change(),input.evidence(),input.reason(),input.immediate());
    }
}
