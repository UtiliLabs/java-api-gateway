package io.utililabs.jag.policy.extraction.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.ValueSample;
import io.utililabs.jag.policy.extraction.management.ValueItemManagement;
import io.utililabs.jag.policy.extraction.management.ValueItemQuery;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 값 추출 관리의 조회·입력 경계다. 클라이언트가 설정 종류와 권한 경로를 바꿀 수 없다. */
@ManagementApi
public class ValueItemController {
    private final ValueItemQuery query;
    private final ValueItemManagement service;

    ValueItemController(ValueItemQuery query,ValueItemManagement service) {
        this.query=query;
        this.service=service;
    }

    record Input(String code,Long revision,ValueItemDocument document,ConfigurationBatch.Evidence evidence,
                 String reason,boolean immediate) {
        ConfigurationChange<@NonNull ValueItemDocument> change() {
            ConfigurationCode.require(code);
            if (document==null) throw SafeFailure.invalid("document","값 추출 항목을 입력하세요.");
            return new ConfigurationChange<>(ValueItemDocument.TYPE,code,revision,document,null);
        }
    }

    @GetMapping("/value-extraction-items")
    PageResult<ValueItemQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/value-extraction-items/{code}")
    io.utililabs.jag.configuration.ConfigurationPolicyService.Detail<@NonNull ValueItemDocument> detail(@PathVariable String code) { return service.detail(code); }

    @PostMapping("/value-extraction-items/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) { return service.validate(input.change()); }

    record Trial(Input item,ValueSample sample) {}

    @PostMapping("/value-extraction-items/sample")
    ValueSample.Result sample(@RequestBody Trial trial) {
        if (trial.item()==null) throw SafeFailure.invalid("item","시험할 항목이 필요합니다.");
        return service.sample(trial.item().change(),trial.sample());
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/value-extraction-items/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                          @RequestBody Removal input) {
        return service.retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }

    @PostMapping("/value-extraction-items")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        return service.save(input.change(),input.evidence(),input.reason(),input.immediate());
    }
}
