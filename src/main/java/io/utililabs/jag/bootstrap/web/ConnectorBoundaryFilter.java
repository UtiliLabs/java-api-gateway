package io.utililabs.jag.bootstrap.web;

import io.utililabs.jag.bootstrap.node.NodeRole;
import io.utililabs.jag.configuration.NodeReadiness;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.core.env.Environment;

/**
 * 모든 dispatch에서 컨테이너가 관측한 TLS·로컬 주소·포트와 대상 경로를 대조한다.
 * 사용자 헤더나 전달받은 포트는 신뢰하지 않는다. 이 검사는 사용자 인증보다 먼저 실행한다.
 */
final class ConnectorBoundaryFilter implements Filter {
    /** 요청을 받은 포트의 역할({@link NodeRole})을 담는 요청 속성이다. 상태 확인이 포트별로 다르게 답할 때 쓴다. */
    static final String ROLE = "io.utililabs.jag.connector.role";
    private static final Pattern AMBIGUOUS = Pattern.compile(
            "(?i)%2f|%5c|%25|%2e|%3b|%00|%0[ad]|//|\\\\|;|(?:^|/)\\.{1,2}(?:/|$)");
    private final List<Endpoint> endpoints = new ArrayList<>();

    private final NodeReadiness readiness;

    ConnectorBoundaryFilter(Environment env, NodeReadiness readiness) {
        this.readiness = readiness;
        var roles = NodeRole.read(env);
        if (NodeRole.ADMIN.port(env) == NodeRole.GATEWAY.port(env)) {
            throw new IllegalArgumentException("업무·관리 Connector의 포트를 분리하십시오.");
        }
        roles.forEach(role -> endpoints.add(new Endpoint(role, role.address(env), role.port(env))));
    }

    /** 불일치 시 본문과 경로 정보 없이 거절한다. 후속 필터의 예외는 원래 컨테이너로 전달한다. */
    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        var http = (HttpServletRequest) request;
        var result = (HttpServletResponse) response;
        // INCLUDE는 원래 요청 URI를 유지하므로 다른 자원의 본문을 끼워 넣을 수 없게 한다.
        if (http.getDispatcherType() == DispatcherType.INCLUDE || !allows(http)) {
            if (!result.isCommitted()) {
                result.resetBuffer();
                result.setStatus(HttpServletResponse.SC_NOT_FOUND);
                result.setHeader("Cache-Control", "no-store");
            }
            return;
        }
        // 상태 확인은 항상 컨트롤러가 답한다. 재진입한 거래는 유입 중지 뒤에도 마칠 수 있어야 한다.
        if (http.getDispatcherType() == DispatcherType.REQUEST) {
            String path = http.getRequestURI().substring(http.getContextPath().length());
            if (!path.equals(HealthController.LIVE) && !path.equals(HealthController.READY)
                    && !(http.getAttribute(ROLE) == NodeRole.ADMIN ? readiness.manageable() : readiness.ready())) {
                result.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
                result.setHeader("Cache-Control", "no-store");
                return;
            }
        }
        chain.doFilter(http, result);
    }

    private boolean allows(HttpServletRequest request) {
        if (!request.isSecure()) {
            return false;
        }
        String path = request.getRequestURI();
        String context = request.getContextPath();
        if (!path.startsWith(context + "/") || AMBIGUOUS.matcher(path).find()) {
            return false;
        }
        var local = InetAddress.ofLiteral(request.getLocalAddr());
        for (Endpoint endpoint : endpoints) {
            if (endpoint.port == request.getLocalPort() && endpoint.address.equals(local)) {
                request.setAttribute(ROLE, endpoint.role);
                return endpoint.serves(path.substring(context.length()));
            }
        }
        return false;
    }

    /** 수신 포트 하나가 내놓는 경로다. 상태 확인은 두 포트 모두 같은 경로로 답한다. */
    private record Endpoint(NodeRole role, InetAddress address, int port) {
        boolean serves(String path) {
            return path.equals(HealthController.LIVE) || path.equals(HealthController.READY) || switch (role) {
                case ADMIN -> under(path, "/admin/ui") || under(path, "/admin/api/v1");
                case GATEWAY -> under(path, "/gateway");
            };
        }

        private static boolean under(String path, String root) {
            return path.equals(root) || path.startsWith(root + "/");
        }
    }
}
