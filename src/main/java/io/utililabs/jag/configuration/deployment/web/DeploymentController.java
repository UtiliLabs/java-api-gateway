package io.utililabs.jag.configuration.deployment.web;

import java.util.UUID;
import io.utililabs.jag.configuration.deployment.DeploymentRetry;
import io.utililabs.jag.configuration.deployment.DeploymentHistory;
import io.utililabs.jag.shared.PageResult;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.RequestParam;
import io.utililabs.jag.configuration.RollbackService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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

    private final DeploymentRetry retry;
    private final DeploymentHistory history;
    private final RollbackService rollback;

    DeploymentController(ManagementGuard guard, DeploymentQuery deployments,RollbackService rollback,DeploymentHistory history,DeploymentRetry retry) {
        this.retry=retry;
        this.history=history;
        this.rollback=rollback;
        this.guard = guard;
        this.deployments = deployments;
    }

    @GetMapping("/deployments")
    PageResult<DeploymentHistory.Row> list(@RequestParam MultiValueMap<String,String> params) {
        return history.list(params);
    }

    @GetMapping("/deployments/{id}/history")
    DeploymentHistory.Detail detail(@PathVariable UUID id) {
        return history.detail(id);
    }

    @GetMapping("/deployments/{id}/retry")
    DeploymentRetry.Preview retryTargets(@PathVariable UUID id) {
        return retry.preview(id);
    }

    @PostMapping("/deployments/{id}/retry")
    Receipt retry(@PathVariable UUID id,@RequestBody DeploymentRetry.Command command) {
        return new Receipt(retry.execute(id,command));
    }

    /** 이력의 성공 작업 한 건을 기준으로 복구 범위를 조회한다. */
    @GetMapping("/deployments/{id}/rollback")
    RollbackService.Impact impact(@PathVariable UUID id) {
        return rollback.preview(id);
    }

    /** 현재 비밀번호와 영향을 확인한 후 별도의 적용 작업을 만든다. */
    @PostMapping("/deployments/{id}/rollback")
    Receipt restore(@PathVariable UUID id,@RequestBody RollbackService.Command command) {
        return new Receipt(rollback.restore(id,command));
    }

    record Receipt(UUID deployment) {}

    /** 저장한 변경이 모든 인스턴스에 적용됐는지 확인한다. 본인이 요청한 작업은 메뉴 권한이 없어도 볼 수 있다. */
    @GetMapping("/deployments/{id}")
    DeploymentQuery.Progress find(@PathVariable UUID id) {
        return guard.signedIn(actor -> deployments.find(actor, id));
    }
}
