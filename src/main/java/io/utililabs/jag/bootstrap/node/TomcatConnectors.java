package io.utililabs.jag.bootstrap.node;

import io.utililabs.jag.configuration.NodeSettings.Connector;
import java.io.IOException;
import java.net.InetAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.stream.IntStream;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import org.springframework.core.env.Environment;
import org.w3c.dom.Element;
import org.xml.sax.SAXException;
import org.xml.sax.helpers.DefaultHandler;

/** 설치와 WAR 기동이 공유하는 Connector 판정이다. 설정 파일은 수정하지 않으며 인증서 비밀을 반환하지 않는다. */
public final class TomcatConnectors {
    private static final String VIRTUAL = "org.apache.catalina.core.StandardVirtualThreadExecutor";

    private TomcatConnectors() {}

    /** Tomcat 설정을 읽는다. 외부 문서 참조와 과도한 중첩을 금지하고 오류에 원문을 싣지 않는다. */
    public static Element read(Path base) {
        var factory = DocumentBuilderFactory.newInstance();
        try (var stream = Files.newInputStream(base.resolve("conf").resolve("server.xml"))) {
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            factory.setAttribute("jdk.xml.maxElementDepth", "64");
            factory.setXIncludeAware(false);
            factory.setExpandEntityReferences(false);
            var parser = factory.newDocumentBuilder();
            parser.setErrorHandler(new DefaultHandler());
            return parser.parse(stream).getDocumentElement();
        } catch (IOException | SAXException | ParserConfigurationException failure) {
            throw new IllegalArgumentException("CATALINA_BASE의 conf/server.xml 경로·읽기 권한·XML 형식을 확인하십시오.");
        }
    }

    /** 역할별 포트와 TLS를 대조한다. 관리 전용 인스턴스의 업무 수신 목록은 비어 있다. */
    public static List<Connector> validate(Element server, Environment env) {
        var roles = NodeRole.read(env);
        // 직접 HTTPS 모드에서 전달 헤더를 인증서 속성으로 바꾸면 실제 연결의 신원을 확인할 수 없다.
        if (roles.contains(NodeRole.GATEWAY) && elements(server, "Valve").stream()
                .anyMatch(valve -> text(valve, "className").endsWith(".SSLValve"))) {
            throw new IllegalArgumentException("업무 포트는 직접 HTTPS 연결의 인증서만 사용합니다. SSLValve 설정을 확인하세요.");
        }
        var all = elements(server, "Connector");
        List<Connector> business = List.of();
        if (NodeRole.ADMIN.port(env) == NodeRole.GATEWAY.port(env)) {
            throw new IllegalArgumentException("관리 포트와 업무 포트를 다르게 설정하십시오.");
        }
        for (var role : NodeRole.values()) {
            int port = role.port(env);
            var matching = all.stream().filter(c -> Integer.toString(port).equals(text(c, "port"))).toList();
            if (!roles.contains(role)) {
                if (!matching.isEmpty()) throw new IllegalArgumentException("사용하지 않는 역할의 Connector를 제거하십시오. 포트 " + port);
                continue;
            }
            if (matching.size() != 1) throw new IllegalArgumentException("포트 " + port + "에 Connector 하나를 설정하십시오.");
            var connector = matching.getFirst();
            var address = role.address(env);
            if (!"true".equalsIgnoreCase(text(connector, "SSLEnabled")) || !"true".equalsIgnoreCase(text(connector, "secure"))
                    || !"https".equalsIgnoreCase(text(connector, "scheme"))) {
                throw new IllegalArgumentException("포트 " + port + "의 SSLEnabled·secure·scheme을 HTTPS 설정과 맞추십시오.");
            }
            if (!address.equals(InetAddress.ofLiteral(text(connector, "address")))) {
                throw new IllegalArgumentException("포트 " + port + "의 주소가 JAG 수신 IP와 다릅니다.");
            }
            var service = (Element) connector.getParentNode();
            String executor = text(connector, "executor");
            if (role == NodeRole.GATEWAY) {
                if (executor.isEmpty() || elements(service, "Executor").stream().noneMatch(e ->
                        executor.equals(text(e, "name")) && VIRTUAL.equals(text(e, "className")))) {
                    throw new IllegalArgumentException("업무 Connector는 같은 Service의 StandardVirtualThreadExecutor를 지정하십시오.");
                }
                String connections = text(connector, "maxConnections");
                // 속성을 생략한 Tomcat NIO Connector의 기본 상한을 따른다.
                business = List.of(new Connector(address.getHostAddress(), port, "HTTPS", certificatePolicy(connector),
                        connections.isEmpty() ? 8192 : Integer.parseInt(connections)));
            }
        }
        return business;
    }

    /** 같은 수신 주소에 서로 다른 인증서 요청 정책을 하나로 축약해 보고하지 않는다. */
    private static String certificatePolicy(Element connector) {
        var modes = elements(connector, "SSLHostConfig").stream().map(host ->
                switch (text(host, "certificateVerification").toLowerCase(Locale.ROOT)) {
                    case "", "none" -> "NONE";
                    case "optional" -> "OPTIONAL";
                    case "required" -> "REQUIRED";
                    default -> throw new IllegalArgumentException("업무 Connector의 certificateVerification을 확인하십시오.");
                }).distinct().toList();
        if (modes.size() != 1) throw new IllegalArgumentException("업무 포트의 SSLHostConfig 인증서 요청 정책을 하나로 맞추십시오.");
        return modes.getFirst();
    }

    /** 속성이 없으면 빈 문자열을 반환한다. */
    public static String text(Element element, String attribute) {
        return element.getAttribute(attribute).strip();
    }

    /** 현재 설정 아래에 있는 지정 요소의 읽기 전용 목록이다. */
    public static List<Element> elements(Element root, String name) {
        var found = root.getElementsByTagName(name);
        return IntStream.range(0, found.getLength()).mapToObj(index -> (Element) found.item(index)).toList();
    }
}
