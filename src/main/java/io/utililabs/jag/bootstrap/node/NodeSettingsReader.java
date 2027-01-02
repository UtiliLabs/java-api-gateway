package io.utililabs.jag.bootstrap.node;

import java.nio.file.Path;
import java.time.DateTimeException;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.NodeSettings;
import org.springframework.core.env.Environment;

/** 인스턴스의 기동 설정을 읽는다. 서버 기동과 설치 점검이 같은 규칙으로 판정한다. */
public final class NodeSettingsReader {
    private NodeSettingsReader() {}

    /** 형식이 틀리면 어느 설정 키를 고쳐야 하는지 적은 예외를 던진다. */
    public static NodeSettings read(Environment env, String version, String contextPath) {
        return read(env, version, contextPath, List.of());
    }

    /** WAR 기동에서는 설치 설정과 대조한 업무 수신 정보만 노드 보고에 포함한다. */
    static NodeSettings read(Environment env, String version, String contextPath, List<NodeSettings.Connector> connectors) {
        // 한 연결은 LISTEN에 사용한다. 대조·하트비트가 빌릴 연결이 없으면 기동이 영구 대기한다.
        if (env.getProperty("spring.datasource.hikari.maximum-pool-size", Integer.class, 10) < 2) {
            throw new IllegalArgumentException("spring.datasource.hikari.maximum-pool-size는 2 이상으로 지정하십시오.");
        }
        var roles = NodeRole.read(env);
        String name = env.getProperty("jag.instance.id", NodeSettings.SINGLE).strip();
        Integer gateway = roles.contains(NodeRole.GATEWAY) ? NodeRole.GATEWAY.port(env) : null;
        Integer admin = roles.contains(NodeRole.ADMIN) ? NodeRole.ADMIN.port(env) : null;
        if (gateway != null && gateway.equals(admin)) {
            throw new IllegalArgumentException("관리 포트와 업무 포트를 다르게 설정하십시오.");
        }
        String address = (gateway == null ? NodeRole.ADMIN : NodeRole.GATEWAY).address(env).getHostAddress();
        return new NodeSettings(name, DeploymentEnvironment.valueOf(env.getRequiredProperty("jag.environment")).name(),
                version, directory(env, name), zone(env), address, gateway, admin, contextPath, connectors,
                env.getProperty("spring.datasource.hikari.maximum-pool-size", Integer.class, 10));
    }

    /** 인스턴스마다 다른 디렉터리를 쓴다. 기본 위치에서는 인스턴스 ID로 나눈다. */
    public static Path directory(Environment env, String name) {
        String configured = env.getProperty("jag.journal.path");
        if (configured != null && !configured.isBlank()) {
            var path = Path.of(configured.strip());
            if (!path.isAbsolute()) {
                throw new IllegalArgumentException("jag.journal.path는 절대 경로로 적으십시오.");
            }
            return path;
        }
        String base = env.getProperty("catalina.base");
        if (base == null || base.isBlank()) {
            throw new IllegalArgumentException("CATALINA_BASE나 jag.journal.path를 지정하십시오.");
        }
        return Path.of(base, "jag-journal", name.toLowerCase(Locale.ROOT)).toAbsolutePath();
    }

    /** 지역 이름은 서머타임 때 같은 시각이 두 번 생길 수 있어 고정 오프셋만 받는다. */
    private static ZoneOffset zone(Environment env) {
        try {
            return ZoneOffset.of(env.getProperty("jag.transaction-id.zone", "+09:00").strip());
        } catch (DateTimeException invalid) {
            throw new IllegalArgumentException("jag.transaction-id.zone은 +09:00이나 Z 같은 고정 오프셋으로 적으십시오.");
        }
    }
}
