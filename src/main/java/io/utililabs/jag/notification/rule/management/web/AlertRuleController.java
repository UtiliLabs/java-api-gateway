package io.utililabs.jag.notification.rule.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.notification.rule.*;
import io.utililabs.jag.notification.rule.management.AlertRuleQuery;
import io.utililabs.jag.notification.rule.management.AlertChoices;
import java.util.List;
import io.utililabs.jag.notification.rule.management.AlertRuleManagement;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 발송 규칙과 시험 요청은 외부 목적지나 발송 자격 증명을 받지 않는다. */
@ManagementApi
public class AlertRuleController {
    private final AlertRuleQuery query;
    private final AlertRuleManagement service;

    private final AlertChoices choices;

    @GetMapping("/alert-rules/options/references")
    List<AlertChoices.Option> options(@RequestParam AlertChoices.Source source,@RequestParam(defaultValue="") String keyword) {
        return choices.options(source,keyword);
    }

    @GetMapping("/alert-rules/options/events")
    List<AlertChoices.Event> events() { return choices.events(); }

    AlertRuleController(AlertRuleQuery query,AlertRuleManagement service,AlertChoices choices) {
        this.choices=choices;
        this.query=query;
        this.service=service;
    }

    record Input(String code,Long revision,AlertRule document,ConfigurationBatch.Evidence evidence,
                 String reason,boolean immediate) {
        ConfigurationChange<@NonNull AlertRule> change() {
            ConfigurationCode.require(code);
            if (document==null) throw SafeFailure.invalid("document","알림 규칙을 입력하세요.");
            return new ConfigurationChange<>(AlertRule.TYPE,code,revision,document,null);
        }
    }

    @GetMapping("/alert-rules")
    PageResult<AlertRuleQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/alert-rules/{code}")
    ConfigurationPolicyService.Detail<@NonNull AlertRule> detail(@PathVariable String code) { return service.detail(code); }

    @PostMapping("/alert-rules/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) { return service.validate(input.change()); }

    record Simulation(Input item,AlertCondition.State previous,AlertCondition.Sample sample) {}

    @PostMapping("/alert-rules/sample")
    AlertRuleManagement.Trial sample(@RequestBody Simulation input) {
        var item=input.item();
        if (item==null) throw SafeFailure.invalid("item","시험할 규칙을 선택하세요.");
        if (item.document()!=null) return service.candidate(item.change(),item.evidence(),input.previous(),input.sample());
        if (item.revision()==null || item.evidence()!=null) throw SafeFailure.invalid("revision","적용된 버전을 선택하세요.");
        return service.applied(item.code(),item.revision(),input.previous(),input.sample());
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/alert-rules/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                          @RequestBody Removal input) {
        return service.retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }

    @PostMapping("/alert-rules")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        return service.save(input.change(),input.evidence(),input.reason(),input.immediate());
    }
}
