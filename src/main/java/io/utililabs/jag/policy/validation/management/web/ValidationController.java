package io.utililabs.jag.policy.validation.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValueItemDocument.Direction;
import java.util.List;
import io.utililabs.jag.policy.ValidationSample;
import io.utililabs.jag.policy.validation.management.ValidationManagement;
import io.utililabs.jag.policy.validation.management.ValidationQuery;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 값 검증 관리의 조회·입력 경계다. 클라이언트가 설정 종류와 권한 경로를 바꿀 수 없다. */
@ManagementApi
public class ValidationController {
    private final ValidationQuery query;
    private final ValidationManagement service;

    ValidationController(ValidationQuery query,ValidationManagement service) {
        this.query=query;
        this.service=service;
    }

    record Input(String code,Long revision,ValidationDocument document,ConfigurationBatch.Evidence evidence,
                 String reason,boolean immediate) {
        ConfigurationChange<@NonNull ValidationDocument> change() {
            ConfigurationCode.require(code);
            if (document==null) throw SafeFailure.invalid("document","값 검증 항목을 입력하세요.");
            return new ConfigurationChange<>(ValidationDocument.TYPE,code,revision,document,null);
        }
    }

    @GetMapping("/apis/options/validations")
    List<ValidationManagement.Option> rules(@RequestParam Direction direction,@RequestParam(defaultValue="") String keyword) {
        return service.options(false,direction,keyword);
    }

    @GetMapping("/value-validation-rules/options/items")
    List<ValidationManagement.Option> items(@RequestParam Direction direction,@RequestParam(defaultValue="") String keyword) {
        return service.options(true,direction,keyword);
    }

    @GetMapping("/value-validation-rules")
    PageResult<ValidationQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/value-validation-rules/{code}")
    io.utililabs.jag.configuration.ConfigurationPolicyService.Detail<@NonNull ValidationDocument> detail(@PathVariable String code) { return service.detail(code); }

    @PostMapping("/value-validation-rules/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) { return service.validate(input.change()); }

    record Trial(Input item,ValidationSample sample) {}

    @PostMapping("/value-validation-rules/sample")
    ValidationSample.Result sample(@RequestBody Trial trial) {
        if (trial.item()==null) throw SafeFailure.invalid("item","시험할 규칙이 필요합니다.");
        return service.sample(trial.item().change(),trial.sample());
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/value-validation-rules/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                          @RequestBody Removal input) {
        return service.retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }

    @PostMapping("/value-validation-rules")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        return service.save(input.change(),input.evidence(),input.reason(),input.immediate());
    }
}
