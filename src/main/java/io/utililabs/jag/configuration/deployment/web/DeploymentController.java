package io.utililabs.jag.configuration.deployment.web;

import java.util.UUID;
import io.utililabs.jag.configuration.deployment.DeploymentQuery;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** 적용 작업의 진행 상태를 돌려준다. */
@ManagementApi
public class DeploymentController {
    private final ManagementGuard guard;
    private final DeploymentQuery deployments;

    DeploymentController(ManagementGuard guard, DeploymentQuery deployments) {
        this.guard = guard;
        this.deployments = deployments;
    }

    /** 저장한 변경이 모든 인스턴스에 적용됐는지 확인한다. 본인이 요청한 작업은 메뉴 권한이 없어도 볼 수 있다. */
    @GetMapping("/deployments/{id}")
    DeploymentQuery.Progress find(@PathVariable UUID id) {
        return guard.signedIn(actor -> deployments.find(actor, id));
    }
}
