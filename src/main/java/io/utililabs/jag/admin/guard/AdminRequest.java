package io.utililabs.jag.admin.guard;

import io.utililabs.jag.admin.session.web.AdminAuthentication;
import io.utililabs.jag.admin.session.web.AdminRequestTrace;
import io.utililabs.jag.shared.ManagementApi;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * 가드가 한 요청을 처리하는 동안 쓰는 인증 결과와 추적 값이다. 요청 스레드 밖에서는 만들 수 없다.
 *
 * @param idempotencyKey 화면이 변경마다 만든 식별 값. 보내지 않았거나 형식이 틀리면 null이다
 * @param path 접두를 뺀 관리 API 경로. 거절된 변경의 대상을 감사에 남길 때 쓴다
 */
record AdminRequest(AdminAuthentication authentication, String trace, String idempotencyKey, String path) {
    private static final int MAX_PATH = 200;

    /** 현재 요청에서 읽는다. 로그인하지 않았으면 거절한다. */
    static AdminRequest current() {
        HttpServletRequest http = ((ServletRequestAttributes) RequestContextHolder.currentRequestAttributes()).getRequest();
        String path = http.getRequestURI().substring(http.getContextPath().length())
                .replaceFirst("^" + ManagementApi.ROOT, "");
        return new AdminRequest(AdminAuthentication.current(), AdminRequestTrace.of(http),
                AdminRequestTrace.idempotencyKey(http), path.substring(0, Math.min(path.length(), MAX_PATH)));
    }
}
