package io.utililabs.jag.bootstrap.node;

import java.net.InetAddress;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Set;
import org.springframework.core.env.Environment;

/** 설치 때 고르는 실행 평면. 사용자의 메뉴 권한이나 기능 모듈과 별개다. 역할마다 수신 포트 하나를 쓴다. */
public enum NodeRole {
    GATEWAY(8443), ADMIN(9443);

    private final int port;

    NodeRole(int port) {
        this.port = port;
    }

    /** 누락 시에만 겸용이 기본이다. 빈 값과 오탈자를 겸용으로 복구하면 원치 않는 포트가 노출된다. */
    public static Set<NodeRole> read(Environment environment) {
        String value = environment.getProperty("jag.node.roles", "GATEWAY,ADMIN");
        EnumSet<NodeRole> roles = EnumSet.noneOf(NodeRole.class);
        for (String item : value.split(",", -1)) {
            try {
                if (!roles.add(valueOf(item.strip()))) {
                    throw new IllegalArgumentException();
                }
            } catch (IllegalArgumentException invalid) {
                throw new IllegalArgumentException("jag.node.roles 설정을 확인하십시오.");
            }
        }
        return Set.copyOf(roles);
    }

    /** 이 역할의 수신 포트다. 정하지 않으면 업무 8443, 관리 9443이다. */
    public int port(Environment env) {
        int configured = env.getProperty(key() + ".port", Integer.class, port);
        if (configured < 1 || configured > 65535) {
            throw new IllegalArgumentException(key() + ".port를 확인하십시오.");
        }
        return configured;
    }

    /** 이 역할의 수신 IP다. 이름 해석 결과에 따라 열리는 주소가 달라지지 않게 IP만 받고 전체 주소는 거절한다. */
    public InetAddress address(Environment env) {
        var address = InetAddress.ofLiteral(env.getProperty(key() + ".address", "127.0.0.1").strip());
        if (address.isAnyLocalAddress() || address.isMulticastAddress()) {
            throw new IllegalArgumentException(key() + ".address에는 이 서버의 IP 하나를 적으십시오.");
        }
        return address;
    }

    private String key() {
        return "jag.connector." + name().toLowerCase(Locale.ROOT);
    }
}
