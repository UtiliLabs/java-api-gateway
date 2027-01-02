package io.utililabs.jag.logconfig.management.web;

import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.logconfig.management.LogExceptionQuery;
import io.utililabs.jag.logconfig.management.LogPolicyService;
import io.utililabs.jag.logconfig.management.LogRetentionPreview;
import io.utililabs.jag.logconfig.policy.LogPolicy.Kind;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.PageResult;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 경로에 지정한 로그 유형을 검증·저장 시에도 강제한다. */
@ManagementApi
public class LogPolicyController {
    private static final String PATH="/{resource:log-policies|file-log-policies}";
    private final LogPolicyService service;

    private final io.utililabs.jag.logconfig.management.LogRetirement retirement;

    LogPolicyController(LogPolicyService service,io.utililabs.jag.logconfig.management.LogRetirement retirement) {
        this.service=service;
        this.retirement=retirement;
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/file-log-policies/{code}")
    io.utililabs.jag.configuration.ConfigurationAuthority.Receipt remove(@PathVariable String code,
            @RequestHeader("If-Match") String revision,@RequestBody Removal input) {
        return retirement.retire(code,io.utililabs.jag.shared.RowRevision.parse(revision),input.generation(),input.reason());
    }

    private static Kind kind(String resource) {
        return "log-policies".equals(resource) ? Kind.DB : Kind.FILE;
    }

    @GetMapping(PATH)
    PageResult<LogExceptionQuery.Row> list(@PathVariable String resource,@RequestParam MultiValueMap<String,String> query) {
        return service.list(kind(resource),query);
    }

    @GetMapping(PATH+"/targets/search")
    java.util.List<LogPolicyService.Option> targets(@PathVariable String resource,@RequestParam String scope,@RequestParam(defaultValue="") String keyword) {
        if (kind(resource)==Kind.FILE ? "API".equals(scope) : "NODE".equals(scope))
            throw io.utililabs.jag.shared.SafeFailure.invalid("scope","대상 유형을 확인하세요.");
        return service.targets(scope,keyword);
    }

    @GetMapping(PATH+"/{code}")
    LogPolicyService.Detail detail(@PathVariable String resource,@PathVariable String code) {
        return service.detail(kind(resource),code);
    }

    @PostMapping(PATH+"/validate")
    ConfigurationBatch.Evidence validate(@PathVariable String resource,@RequestBody LogPolicyService.Input input) {
        return service.validate(kind(resource),input);
    }

    @PostMapping("/log-policies/retention-preview")
    LogRetentionPreview.Impact preview(@RequestBody LogPolicyService.Input input) {
        return service.preview(input);
    }

    @PostMapping(PATH)
    ConfigurationBatch.Result save(@PathVariable String resource,@RequestBody LogPolicyService.Input input) {
        return service.save(kind(resource),input);
    }
}
