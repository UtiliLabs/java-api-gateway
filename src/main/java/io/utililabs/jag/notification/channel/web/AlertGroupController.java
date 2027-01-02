package io.utililabs.jag.notification.channel.web;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.notification.channel.*;
import io.utililabs.jag.shared.*;
import java.util.List;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 검증과 저장은 분리한다. 조회에서는 발송 주소와 보호 값이 반환되지 않는다. */
@ManagementApi
public class AlertGroupController {
    private final AlertGroupQuery query;
    private final AlertGroupManagement service;
    private final AlertMembers members;

    AlertGroupController(AlertGroupQuery query,AlertGroupManagement service,AlertMembers members) {
        this.query=query;
        this.service=service;
        this.members=members;
    }

    @GetMapping("/alert-groups")
    PageResult<AlertGroupQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/alert-groups/options/members")
    List<AlertMembers.Member> options(@RequestParam(defaultValue="") String keyword) { return members.search(keyword); }

    @GetMapping("/alert-groups/{code}")
    AlertGroupManagement.View detail(@PathVariable String code) { return service.view(code); }

    @PostMapping("/alert-groups/validate")
    AlertGroupManagement.Preview validate(@RequestBody AlertGroupManagement.Edit item) {
        return service.inspect(item);
    }

    record Save(AlertGroupManagement.Edit item,AlertGroupManagement.Preview preview,String reason,boolean immediate) {}

    @PostMapping("/alert-groups")
    ConfigurationBatch.Result save(@RequestBody Save input) {
        return service.submit(input.item(),input.preview(),input.reason(),input.immediate());
    }

    record Removal(long generation,String reason) {}

    @DeleteMapping("/alert-groups/{code}")
    ConfigurationAuthority.Receipt remove(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                          @RequestBody Removal input) {
        return service.retire(code,RowRevision.parse(revision),input.generation(),input.reason());
    }
}
