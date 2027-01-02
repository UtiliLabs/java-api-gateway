package io.utililabs.jag.configuration.deployment.web;

import io.utililabs.jag.configuration.deployment.InstanceReload;
import io.utililabs.jag.configuration.deployment.InstanceMembership;
import io.utililabs.jag.configuration.deployment.InstanceStatusQuery;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.PageResult;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 현재 기동의 설정 상태와 재적재 요청을 제공한다. 운영 설정 자체의 변경은 적용 관리에서만 받는다. */
@ManagementApi
public class InstanceStatusController {
    private final InstanceStatusQuery query;
    private final InstanceReload reload;
    private final InstanceMembership membership;

    InstanceStatusController(InstanceStatusQuery query,InstanceReload reload,InstanceMembership membership) {
        this.membership=membership;
        this.query=query;
        this.reload=reload;
    }

    @GetMapping("/instances")
    PageResult<InstanceStatusQuery.Row> list(@RequestParam MultiValueMap<String,String> params) {
        return query.list(params);
    }

    @GetMapping("/instances/{name}")
    InstanceStatusQuery.Detail detail(@PathVariable String name) {
        return query.detail(name);
    }

    @PostMapping("/instances/{name}/gid")
    boolean gid(@PathVariable String name,@RequestBody InstanceMembership.GidCommand command) {
        return membership.configureGid(name,command);
    }

    @PostMapping("/instances/{name}/membership")
    boolean membership(@PathVariable String name,@RequestBody InstanceMembership.Command command) {
        return membership.change(name,command);
    }

    @PostMapping("/instances/{name}/resync")
    InstanceReload.Receipt resync(@PathVariable String name,@RequestBody InstanceReload.Command command) {
        return reload.request(name,command);
    }
}
