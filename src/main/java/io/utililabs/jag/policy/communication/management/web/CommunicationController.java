package io.utililabs.jag.policy.communication.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.communication.CommunicationPolicy;
import io.utililabs.jag.policy.communication.CommunicationPolicy.Kind;
import io.utililabs.jag.policy.communication.management.CommunicationManagement;
import io.utililabs.jag.policy.communication.management.CommunicationQuery;
import io.utililabs.jag.policy.communication.management.CommunicationOptions;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 통신·비동기 관리의 조회·입력 경계다. 클라이언트가 설정 종류와 권한 경로를 바꿀 수 없다. */
@ManagementApi
public class CommunicationController {
    private final CommunicationQuery query;
    private final CommunicationManagement service;

    private final CommunicationOptions options;

    CommunicationController(CommunicationQuery query,CommunicationManagement service,CommunicationOptions options) {
        this.options=options;
        this.query=query;
        this.service=service;
    }

    record Input(String code,Long revision,CommunicationPolicy document,ConfigurationBatch.Evidence evidence,
                 String reason,boolean immediate) {
        ConfigurationChange<@NonNull CommunicationPolicy> change() {
            ConfigurationCode.require(code);
            if (document==null) throw SafeFailure.invalid("document","통신·비동기 정책를 입력하세요.");
            return new ConfigurationChange<>(document.typeKey().type(),code,revision,document,null);
        }
        Kind kind() { return document.typeKey(); }
    }

    @GetMapping("/processing-policies/options")
    java.util.List<CommunicationOptions.Option> options(@RequestParam String ref,@RequestParam(defaultValue="") String keyword,
            @RequestParam(defaultValue="") String adapter,@RequestParam(defaultValue="") String channel) {
        return options.search(ref,keyword,adapter,channel);
    }

    @GetMapping("/processing-policies")
    PageResult<CommunicationQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/processing-policies/{kind}/{code}")
    io.utililabs.jag.configuration.ConfigurationPolicyService.Detail<@NonNull CommunicationPolicy> detail(
            @PathVariable Kind kind,@PathVariable String code) { return service.handler(kind).detail(code); }

    @PostMapping("/processing-policies/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) {
        var change=input.change();
        return service.handler(input.kind()).validate(change);
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/processing-policies/{kind}/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable Kind kind,@PathVariable String code,
                                          @RequestHeader("If-Match") String revision,@RequestBody Removal input) {
        return service.handler(kind).retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }

    @PostMapping("/processing-policies")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        var change=input.change();
        return service.handler(input.kind()).save(change,input.evidence(),input.reason(),input.immediate());
    }
}
