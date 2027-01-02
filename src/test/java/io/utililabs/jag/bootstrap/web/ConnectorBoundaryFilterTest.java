package io.utililabs.jag.bootstrap.web;

import static java.util.Objects.requireNonNull;
import io.utililabs.jag.configuration.NodeReadiness;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.ServletException;
import java.io.IOException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;

/** 수신 경계의 URL, 실제 소켓, 역할 조합을 최종 통합 시험에서 함께 확인한다. */
class ConnectorBoundaryFilterTest {
    private static final String UI = "/jag/admin/ui/";
    private static final String API = "/jag/admin/api/v1/session";
    private static final String TRADE = "/jag/gateway/echo";

    private MockHttpServletRequest request(int port, String path) {
        var request = new MockHttpServletRequest("GET", path);
        request.setContextPath("/jag");
        request.setLocalAddr("127.0.0.1");
        request.setLocalPort(port);
        request.setSecure(true);
        request.setServerPort(9443);
        request.addHeader("Host", "localhost:9443");
        request.addHeader("Forwarded", "host=localhost:9443;proto=https");
        return request;
    }

    private void check(String roles, MockHttpServletRequest request, boolean allowed)
            throws IOException, ServletException {
        var env = new MockEnvironment().withProperty("jag.node.roles", requireNonNull(roles));
        var response = new MockHttpServletResponse();
        var chain = new MockFilterChain();
        var ready = new NodeReadiness();
        ready.clear(NodeReadiness.CONFIGURATION);
        new ConnectorBoundaryFilter(env, ready).doFilter(request, response, chain);
        assertEquals(allowed, chain.getRequest() == request);
        assertEquals(allowed ? 200 : 404, response.getStatus());
    }

    @Test
    void admissionFollowsRoleWithoutHidingHealthOrLeakingRoutes() throws Exception {
        var state = new NodeReadiness();
        var filter = new ConnectorBoundaryFilter(new MockEnvironment(), state);
        status(filter, 9443, API, 503);
        status(filter, 8443, TRADE, 503);
        status(filter, 8443, API, 404);
        status(filter, 8443, "/jag/health/ready", 200);
        state.clear(NodeReadiness.CONFIGURATION);
        state.block(NodeReadiness.DRAINING, "업무 중지");
        status(filter, 9443, API, 200);
        status(filter, 8443, TRADE, 503);
        state.clear(NodeReadiness.DRAINING);
        state.authorityAvailable(false);
        status(filter, 9443, API, 503);
        status(filter, 8443, TRADE, 200);
        state.authorityAvailable(true);
        state.block(NodeReadiness.MEMBERSHIP, "기동 교체");
        status(filter, 9443, API, 503);
        status(filter, 8443, TRADE, 503);
    }

    private void status(ConnectorBoundaryFilter filter, int port, String path, int expected) throws Exception {
        var response = new MockHttpServletResponse();
        var chain = new MockFilterChain();
        filter.doFilter(request(port, path), response, chain);
        assertEquals(expected, response.getStatus());
        assertEquals(expected == 200, chain.getRequest() != null);
    }

    @Test
    void onlyTheReceivingConnectorCanGrantAccess() throws Exception {
        for (String path : List.of(UI, API, UI + "assets/main.js")) {
            check("ADMIN", request(9443, path), true);
            check("GATEWAY", request(9443, path), false);
            check("ADMIN,GATEWAY", request(8443, path), false);
            check("GATEWAY,ADMIN", request(9444, path), false);
        }
        check("GATEWAY", request(8443, TRADE), true);
        check("ADMIN", request(8443, TRADE), false);
        check("GATEWAY,ADMIN", request(9443, TRADE), false);
        var plain = request(9443, API);
        plain.setSecure(false);
        check("ADMIN", plain, false);
        var other = request(9443, UI);
        other.setLocalAddr("127.0.0.2");
        check("ADMIN", other, false);
    }

    @Test
    void rejectAmbiguousPathsAndCrossPlaneDispatch() throws Exception {
        for (String suffix : List.of("../api", "a/./b", "a//b", "%2e%2E/x", "%252e", "%2f", "a;b", "x\\y")) {
            check("ADMIN", request(9443, UI + suffix), false);
        }
        for (DispatcherType type : DispatcherType.values()) {
            var request = request(8443, API);
            request.setDispatcherType(type);
            request.setMethod("OPTIONS");
            check("ADMIN,GATEWAY", request, false);
        }
        check("ADMIN", request(9443, "/jag/admin/uix"), false);
        check("ADMIN", request(9443, "/jag/admin/api/v10"), false);
    }

    @Test
    void rejectInvalidBootstrap() {
        for (String roles : List.of("", " ", "UNKNOWN", "ADMIN,", "ADMIN,ADMIN")) {
            var invalid = new MockEnvironment().withProperty("jag.node.roles", requireNonNull(roles));
            assertThrows(IllegalArgumentException.class, () -> new ConnectorBoundaryFilter(invalid, new NodeReadiness()));
        }
        var conflict = new MockEnvironment().withProperty("jag.connector.gateway.port", "9443");
        assertThrows(IllegalArgumentException.class, () -> new ConnectorBoundaryFilter(conflict, new NodeReadiness()));
    }
}
