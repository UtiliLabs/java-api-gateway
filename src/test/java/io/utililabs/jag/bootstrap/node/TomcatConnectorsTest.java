package io.utililabs.jag.bootstrap.node;

import io.utililabs.jag.configuration.NodeSettings.Connector;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;
import org.w3c.dom.Element;

import static org.junit.jupiter.api.Assertions.*;

/** 배포 예제 원문과 같은 설정으로 겸용·관리 전용·업무 전용의 보고 내용과 기동 차단을 확인한다. */
class TomcatConnectorsTest {
    @TempDir Path base;

    private Element sample() throws IOException {
        Path target = Files.createDirectories(base.resolve("conf")).resolve("server.xml");
        Files.copy(Path.of("docs/config/tomcat-connectors.xml"), target);
        return TomcatConnectors.read(base);
    }

    @Test
    void matchRolesAndReportOnlyBusinessPorts() throws IOException {
        var server = sample();
        var env = new MockEnvironment();
        var expected = List.of(new Connector("127.0.0.1", 8443, "HTTPS", "NONE", 1024));
        assertEquals(expected, TomcatConnectors.validate(server, env));
        var connectors = TomcatConnectors.elements(server, "Connector");
        env.setProperty("jag.node.roles", "ADMIN");
        assertThrows(IllegalArgumentException.class, () -> TomcatConnectors.validate(server, env));
        server.removeChild(connectors.getFirst());
        assertTrue(TomcatConnectors.validate(server, env).isEmpty());
        server.removeChild(connectors.getLast());
        server.appendChild(connectors.getFirst());
        env.setProperty("jag.node.roles", "GATEWAY");
        assertEquals(expected, TomcatConnectors.validate(server, env));
        var tls = TomcatConnectors.elements(server, "SSLHostConfig").getFirst();
        tls.setAttribute("certificateVerification", "optional");
        assertEquals("OPTIONAL", TomcatConnectors.validate(server, env).getFirst().clientCertificate());
        tls.setAttribute("certificateVerification", "required");
        assertEquals("REQUIRED", TomcatConnectors.validate(server, env).getFirst().clientCertificate());
        tls.setAttribute("certificateVerification", "unknown");
        assertThrows(IllegalArgumentException.class, () -> TomcatConnectors.validate(server, env));
    }

    @Test
    void rejectForwardedCertificateValve() throws IOException {
        var server = sample();
        var valve = server.getOwnerDocument().createElement("Valve");
        valve.setAttribute("className", "org.apache.catalina.valves.SSLValve");
        server.appendChild(valve);
        assertThrows(IllegalArgumentException.class, () -> TomcatConnectors.validate(server, new MockEnvironment()));
    }

    @Test
    void rejectWrongExecutorAndPortCollision() throws IOException {
        var server = sample();
        var env = new MockEnvironment().withProperty("jag.connector.admin.port", "8443");
        assertThrows(IllegalArgumentException.class, () -> TomcatConnectors.validate(server, env));
        env.setProperty("jag.connector.admin.port", "9443");
        TomcatConnectors.elements(server, "Connector").getFirst().setAttribute("executor", "jagAdmin");
        assertThrows(IllegalArgumentException.class, () -> TomcatConnectors.validate(server, env));
    }

    @Test
    void rejectDoctype() throws IOException {
        var file = Files.createDirectories(base.resolve("conf")).resolve("server.xml");
        Files.writeString(file, "<!DOCTYPE Server><Server/>", StandardCharsets.UTF_8);
        assertThrows(IllegalArgumentException.class, () -> TomcatConnectors.read(base));
    }
}
