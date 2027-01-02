package io.utililabs.jag.policy.assignment.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.AssignmentDocument;
import io.utililabs.jag.policy.ValueItemDocument.Direction;
import java.util.List;
import io.utililabs.jag.policy.AssignmentSample;
import io.utililabs.jag.policy.assignment.management.AssignmentManagement;
import io.utililabs.jag.policy.assignment.management.AssignmentQuery;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 값 설정 관리의 조회·입력 경계다. 클라이언트가 설정 종류와 권한 경로를 바꿀 수 없다. */
@ManagementApi
public class AssignmentController {
    private final AssignmentQuery query;
    private final AssignmentManagement service;

    AssignmentController(AssignmentQuery query,AssignmentManagement service) {
        this.query=query;
        this.service=service;
    }

    record Input(String code,Long revision,AssignmentDocument document,ConfigurationBatch.Evidence evidence,
                 String reason,boolean immediate) {
        ConfigurationChange<@NonNull AssignmentDocument> change() {
            ConfigurationCode.require(code);
            if (document==null) throw SafeFailure.invalid("document","값 설정 항목을 입력하세요.");
            return new ConfigurationChange<>(AssignmentDocument.TYPE,code,revision,document,null);
        }
    }

    @GetMapping("/apis/options/assignments")
    List<AssignmentManagement.Option> rules(@RequestParam Direction direction,@RequestParam(defaultValue="") String keyword) {
        return service.options(false,direction,keyword);
    }

    @GetMapping("/value-assignments/options/items")
    List<AssignmentManagement.Option> items(@RequestParam Direction direction,@RequestParam(defaultValue="") String keyword) {
        return service.options(true,direction,keyword);
    }

    @GetMapping("/value-assignments")
    PageResult<AssignmentQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/value-assignments/{code}")
    io.utililabs.jag.configuration.ConfigurationPolicyService.Detail<@NonNull AssignmentDocument> detail(@PathVariable String code) { return service.detail(code); }

    @PostMapping("/value-assignments/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) { return service.validate(input.change()); }

    record Trial(Input item,AssignmentSample sample) {}

    @PostMapping("/value-assignments/sample")
    AssignmentSample.Result sample(@RequestBody Trial trial) {
        if (trial.item()==null) throw SafeFailure.invalid("item","시험할 규칙이 필요합니다.");
        return service.sample(trial.item().change(),trial.sample());
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/value-assignments/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                          @RequestBody Removal input) {
        return service.retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }

    @PostMapping("/value-assignments")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        return service.save(input.change(),input.evidence(),input.reason(),input.immediate());
    }
}
