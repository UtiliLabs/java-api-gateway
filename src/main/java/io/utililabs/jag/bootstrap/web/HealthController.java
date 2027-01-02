package io.utililabs.jag.bootstrap.web;

import java.util.Map;
import io.utililabs.jag.bootstrap.node.NodeRole;
import io.utililabs.jag.configuration.NodeReadiness;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RestController;

/**
 * 로드밸런서와 설치 점검이 부르는 상태 확인이다. 인증 없이 열리므로 준비 여부만 답하고 이유는 적지 않는다.
 * 이유는 인스턴스 관리 화면과 로그에서 확인한다.
 */
@RestController
class HealthController {
    /** 프로세스가 응답하는지 확인하는 경로다. 실패하면 재시작 대상이다. */
    static final String LIVE = "/health/live";
    /** 새 요청을 보내도 되는지 확인하는 경로다. 실패하면 로드밸런서가 잠시 제외한다. */
    static final String READY = "/health/ready";
    private final NodeReadiness readiness;

    HealthController(NodeReadiness readiness) {
        this.readiness = readiness;
    }

    @GetMapping(LIVE)
    ResponseEntity<Map<String, String>> live() {
        return answer(true);
    }

    /** 업무 포트는 거래를 받을 수 있을 때만, 관리 포트는 설정·기동 소유권과 권위 DB를 확인했을 때 준비된 것으로 답한다. */
    @GetMapping(READY)
    ResponseEntity<Map<String, String>> ready(@RequestAttribute(ConnectorBoundaryFilter.ROLE) NodeRole role) {
        return answer(role == NodeRole.ADMIN ? readiness.manageable() : readiness.ready());
    }

    private static ResponseEntity<Map<String, String>> answer(boolean up) {
        return ResponseEntity.status(up ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
                .cacheControl(CacheControl.noStore()).body(Map.of("status", up ? "UP" : "DOWN"));
    }
}
