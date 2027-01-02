package io.utililabs.jag.approval.web;

import io.utililabs.jag.approval.request.PendingDeploymentQuery;
import io.utililabs.jag.approval.request.PendingDeploymentService;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.PageResult;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 승인 묶음의 조회·영향 확인과 실제 접수를 나눈다. */
@ManagementApi
public class PendingDeploymentController {
    private final PendingDeploymentQuery query;
    private final PendingDeploymentService service;

    PendingDeploymentController(PendingDeploymentQuery query,PendingDeploymentService service) {
        this.query=query;
        this.service=service;
    }

    @PostMapping("/deployments/{id}/cancel")
    java.util.UUID cancel(@PathVariable java.util.UUID id,@RequestBody java.util.Map<String,Object> body) {
        return service.withdraw(id,body);
    }

    @GetMapping("/deployments/pending/menus")
    java.util.List<String> menus() {
        return query.menus();
    }

    @GetMapping("/deployments/pending/item")
    java.util.List<PendingDeploymentQuery.Row> item(@RequestParam String menu,@RequestParam String kind,@RequestParam String code,
                                                     @RequestParam long revision) {
        return query.item(menu,kind,code,revision);
    }

    @GetMapping("/deployments/pending")
    PageResult<PendingDeploymentQuery.Row> list(@RequestParam MultiValueMap<String,String> params) {
        return query.list(params);
    }

    @PostMapping("/deployments/pending/preview")
    PendingDeploymentService.Plan preview(@RequestBody PendingDeploymentService.Scope scope) {
        return service.preview(scope);
    }

    @PostMapping("/deployments/pending/execute")
    PendingDeploymentService.Receipt execute(@RequestBody PendingDeploymentService.Command command) {
        return service.execute(command);
    }
}
