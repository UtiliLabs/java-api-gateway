package io.utililabs.jag.oauth.internal.policy.web;

import io.utililabs.jag.oauth.internal.policy.PolicyQuery;
import io.utililabs.jag.oauth.internal.policy.PolicyManagement;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.shared.*;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 인증 정책 관리 API다. 발급 자격증명이나 키 원문을 반환하지 않는다. */
@ManagementApi
public class PolicyController {
    private final PolicyQuery query;

    private final PolicyManagement policies;

    PolicyController(PolicyQuery query,PolicyManagement policies) { this.query=query; this.policies=policies; }

    record Input(Long revision,OAuthPolicyDocument document,ConfigurationAuthority.Validation validation,String reason) {}

    @GetMapping("/auth-policies/options")
    PolicyManagement.Choices choices() { return policies.choices(); }

    @GetMapping("/auth-policies/{kind:AUTH_SERVER|ACCESS_POLICY}/{code}")
    PolicyManagement.Detail detail(@PathVariable String kind,@PathVariable String code) {
        return policies.detail(kind,code);
    }

    @PostMapping("/auth-policies/{kind:AUTH_SERVER|ACCESS_POLICY}/{code}/validate")
    ConfigurationAuthority.Validation validate(@PathVariable String kind,@PathVariable String code,@RequestBody Input input) {
        return policies.validate(kind,code,input.revision(),input.document());
    }

    @PostMapping("/auth-policies/{kind:AUTH_SERVER|ACCESS_POLICY}/{code}")
    ConfigurationAuthority.Receipt create(@PathVariable String kind,@PathVariable String code,@RequestBody Input input) {
        if (input.revision()!=null) throw SafeFailure.conflict();
        return policies.save(kind,code,null,input.document(),input.validation(),input.reason());
    }

    @PatchMapping("/auth-policies/{kind:AUTH_SERVER|ACCESS_POLICY}/{code}")
    ConfigurationAuthority.Receipt edit(@PathVariable String kind,@PathVariable String code,
                                         @RequestHeader("If-Match") String revision,@RequestBody Input input) {
        long expected=RowRevision.parse(revision);
        if (input.revision()==null) throw SafeFailure.conflict();
        RowRevision.require(expected,input.revision());
        return policies.save(kind,code,expected,input.document(),input.validation(),input.reason());
    }

    @GetMapping("/auth-policies")
    PageResult<PolicyQuery.Row> list(@RequestParam MultiValueMap<String,String> params) {
        return query.list(params);
    }
}
