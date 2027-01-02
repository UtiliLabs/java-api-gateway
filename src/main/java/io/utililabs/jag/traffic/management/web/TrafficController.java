package io.utililabs.jag.traffic.management.web;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.traffic.TrafficDocument;
import io.utililabs.jag.traffic.management.TrafficManagement.Kind;
import io.utililabs.jag.traffic.TrafficDocument.Scope;
import java.util.List;
import io.utililabs.jag.traffic.management.TrafficManagement;
import io.utililabs.jag.traffic.management.TrafficQuery;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 호출량·부하 관리의 조회·입력 경계다. 클라이언트가 설정 종류와 권한 경로를 바꿀 수 없다. */
@ManagementApi
public class TrafficController {
    private final TrafficQuery query;
    private final TrafficManagement service;

    TrafficController(TrafficQuery query,TrafficManagement service) {
        this.query=query;
        this.service=service;
    }

    record Input(String code,Long revision,TrafficDocument document,ConfigurationBatch.Evidence evidence,
                 String reason,boolean immediate) {
        ConfigurationChange<@NonNull TrafficDocument> change() {
            ConfigurationCode.require(code);
            if (document==null) throw SafeFailure.invalid("document","호출량 정책 또는 공유 그룹를 입력하세요.");
            return new ConfigurationChange<>(document.definition(),code,revision,document,null);
        }
        Kind kind() { return document.definition()==TrafficDocument.GROUP?Kind.GROUP:Kind.POLICY; }
    }

    @GetMapping("/traffic-policies/options")
    List<TrafficManagement.Option> options(@RequestParam Scope scope,
                                             @RequestParam(defaultValue="") String keyword) {
        return service.options(scope,keyword);
    }

    @GetMapping("/traffic-policies")
    PageResult<TrafficQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/traffic-policies/{kind}/{code}")
    io.utililabs.jag.configuration.ConfigurationPolicyService.Detail<@NonNull TrafficDocument> detail(
            @PathVariable Kind kind,@PathVariable String code) { return service.handler(kind).detail(code); }

    @PostMapping("/traffic-policies/validate")
    ConfigurationBatch.Evidence validate(@RequestBody Input input) {
        var change=input.change();
        return service.handler(input.kind()).validate(change);
    }

    record Sample(Input item,io.utililabs.jag.traffic.management.TrafficSample.Input sample) {}

    @PostMapping("/traffic-policies/sample")
    io.utililabs.jag.traffic.management.TrafficSample.Result sample(@RequestBody Sample input) {
        if (input.item()==null) throw SafeFailure.invalid("item","시험할 설정을 입력하세요.");
        return service.sample(input.item().change(),input.sample());
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/traffic-policies/{kind}/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable Kind kind,@PathVariable String code,
                                          @RequestHeader("If-Match") String revision,@RequestBody Removal input) {
        return service.handler(kind).retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }

    @PostMapping("/traffic-policies")
    ConfigurationBatch.Result save(@RequestBody Input input) {
        var change=input.change();
        return service.handler(input.kind()).save(change,input.evidence(),input.reason(),input.immediate());
    }
}
