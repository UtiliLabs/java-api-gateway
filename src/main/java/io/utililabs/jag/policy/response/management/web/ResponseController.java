package io.utililabs.jag.policy.response.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.response.ResponseSetting;
import io.utililabs.jag.policy.response.management.ResponseManagement.Kind;
import io.utililabs.jag.policy.response.management.ResponseManagement.Reference;
import java.util.List;
import io.utililabs.jag.policy.response.management.ResponseManagement;
import io.utililabs.jag.policy.response.management.ResponseQuery;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 응답 코드 관리의 조회·입력 경계다. 클라이언트가 설정 종류와 권한 경로를 바꿀 수 없다. */
@ManagementApi
public class ResponseController {
    private final ResponseQuery query;
    private final ResponseManagement service;

    ResponseController(ResponseQuery query,ResponseManagement service) {
        this.query=query;
        this.service=service;
    }

    record Input(String code,Long revision,ResponseSetting document,ConfigurationBatch.Evidence evidence,
                 String reason,boolean immediate) {
        ConfigurationChange<@NonNull ResponseSetting> change() {
            ConfigurationCode.require(code);
            if (document==null) throw SafeFailure.invalid("document","응답 정책 또는 메시지를 입력하세요.");
            return new ConfigurationChange<>(document.definition(),code,revision,document,null);
        }
        Kind kind() { return document instanceof io.utililabs.jag.policy.response.ResponseDocument?Kind.CODE:Kind.MESSAGE; }
    }

    @GetMapping("/response-policies/options")
    List<ResponseManagement.Option> options(@RequestParam Reference ref,@RequestParam(defaultValue="") String adapter,
                                             @RequestParam(defaultValue="") String keyword) {
        return service.options(ref,adapter,keyword);
    }

    @GetMapping("/response-policies")
    PageResult<ResponseQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/response-policies/{kind}/{code}")
    io.utililabs.jag.configuration.ConfigurationPolicyService.Detail<@NonNull ResponseSetting> detail(
            @PathVariable Kind kind,@PathVariable String code) { return service.handler(kind).detail(code); }

    @PostMapping("/response-policies/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) { return service.handler(input.kind()).validate(input.change()); }

    record Trial(Input item,io.utililabs.jag.policy.response.ResponseDocument.Stage stage,String original,int status,String tid) {}

    @PostMapping("/response-policies/sample")
    ResponseManagement.Trial sample(@RequestBody Trial trial) {
        if (trial.item()==null) throw SafeFailure.invalid("item","응답 정책을 입력하세요.");
        return service.sample(trial.item().change(),trial.stage(),trial.original(),trial.status(),trial.tid());
    }

    record Sample(long revision,String tid) {}
    record Rendered(String body) {}

    @PostMapping("/response-policies/messages/{code}/preview")
    Rendered preview(@PathVariable String code,@RequestBody Sample sample) {
        return new Rendered(service.preview(code,sample.revision(),sample.tid()));
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/response-policies/{kind}/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable Kind kind,@PathVariable String code,
                                          @RequestHeader("If-Match") String revision,@RequestBody Removal input) {
        return service.handler(kind).retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }

    @PostMapping("/response-policies")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        return service.handler(input.kind()).save(input.change(),input.evidence(),input.reason(),input.immediate());
    }
}
