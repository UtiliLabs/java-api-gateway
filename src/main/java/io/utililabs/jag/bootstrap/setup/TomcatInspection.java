package io.utililabs.jag.bootstrap.setup;

import static io.utililabs.jag.configuration.InstallationFinding.failed;
import static io.utililabs.jag.configuration.InstallationFinding.of;
import static io.utililabs.jag.configuration.InstallationFinding.passed;
import static io.utililabs.jag.configuration.InstallationFinding.warned;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.jar.JarFile;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import io.utililabs.jag.bootstrap.node.NodeRole;
import io.utililabs.jag.configuration.InstallationFinding;
import org.springframework.core.env.Environment;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXException;

/**
 * 외부 Tomcat의 버전과 server.xml이 이 인스턴스의 역할과 맞는지 읽기만 한다. 파일을 고치지 않고 어느 값을 바꿀지 알린다.
 * 인증서는 유효 기간과 접속 이름이 있는지 확인하고, 비밀번호와 개인키는 결과에 넣지 않는다.
 */
final class TomcatInspection {
    private static final String VIRTUAL = "org.apache.catalina.core.StandardVirtualThreadExecutor";
    private static final Duration RENEWAL = Duration.ofDays(30);
    private final Environment env;
    private final Path home;
    private final Path base;

    private TomcatInspection(Environment env, Path home, Path base) {
        this.env = env;
        this.home = home;
        this.base = base;
    }

    /** 위치를 모르면 경고 하나만 남긴다. 명령 인자가 환경 변수보다 먼저다. */
    static List<InstallationFinding> inspect(Environment env, String option) {
        String base = option != null ? option : env.getProperty("CATALINA_BASE", env.getProperty("CATALINA_HOME", ""));
        if (base.isBlank()) {
            return List.of(warned("TOMCAT", "Tomcat 설정은 확인하지 못했습니다. --tomcat에 CATALINA_BASE 경로를 적으면 포트와 인증서까지 확인합니다."));
        }
        var inspection = new TomcatInspection(env, Path.of(option != null ? option : env.getProperty("CATALINA_HOME", base)), Path.of(base));
        var findings = new ArrayList<InstallationFinding>();
        findings.add(inspection.version());
        inspection.connectors(findings);
        return findings;
    }

    private InstallationFinding version() {
        Path library = home.resolve("lib").resolve("catalina.jar");
        try (var jar = new JarFile(library.toFile())) {
            String version = jar.getManifest().getMainAttributes().getValue("Implementation-Version");
            return of("TOMCAT", version != null && version.startsWith("11."), "Tomcat " + version,
                    "Tomcat 11이 필요합니다. 지금은 " + version + "입니다.");
        } catch (IOException | RuntimeException missing) {
            return failed("TOMCAT", "Tomcat 설치 경로가 아닙니다: " + home);
        }
    }

    private void connectors(List<InstallationFinding> findings) {
        Element server;
        try {
            server = parse(base.resolve("conf").resolve("server.xml"));
        } catch (IOException | SAXException | ParserConfigurationException | RuntimeException broken) {
            findings.add(failed("CONNECTOR", "conf/server.xml을 읽을 수 없습니다: " + base));
            return;
        }
        var open = new ArrayList<>(elements(server, "Connector"));
        for (NodeRole role : NodeRole.read(env).stream().sorted().toList()) {
            String label = role == NodeRole.ADMIN ? "관리" : "업무";
            int port = role.port(env);
            var connector = open.stream().filter(item -> text(item, "port").equals(Integer.toString(port))).findFirst();
            if (connector.isEmpty()) {
                findings.add(failed("CONNECTOR", label + " 포트 " + port + "의 Connector가 server.xml에 없습니다. tomcat-connectors.xml 예제를 참고하십시오."));
                continue;
            }
            open.remove(connector.get());
            findings.add(connector(server, connector.get(), role, label));
            findings.add(certificate(connector.get(), label));
            findings.add(available(role.address(env), port, label));
        }
        if (!open.isEmpty()) {
            findings.add(warned("CONNECTOR", "JAG가 쓰지 않는 포트가 열려 있습니다: "
                    + open.stream().map(item -> text(item, "port")).collect(Collectors.joining(", ")) + ". 필요 없으면 server.xml에서 지우십시오."));
        }
    }

    private InstallationFinding connector(Element server, Element connector, NodeRole role, String label) {
        InetAddress address = role.address(env);
        String problem = null;
        if (!"true".equalsIgnoreCase(text(connector, "SSLEnabled")) || !"true".equalsIgnoreCase(text(connector, "secure"))) {
            problem = "SSLEnabled=\"true\"와 secure=\"true\"가 필요합니다.";
        } else if (!text(connector, "address").equals(address.getHostAddress())) {
            problem = "address를 설정의 주소 " + address.getHostAddress() + "와 같게 하십시오.";
        } else if (role == NodeRole.GATEWAY && elements(server, "Executor").stream().noneMatch(executor ->
                text(executor, "name").equals(text(connector, "executor")) && text(executor, "className").equals(VIRTUAL))) {
            problem = "executor가 StandardVirtualThreadExecutor여야 합니다.";
        }
        return of("CONNECTOR", problem == null, label + " 포트 " + text(connector, "port") + " HTTPS", label + " Connector: " + problem);
    }

    /** 이 계정이 읽을 수 없는 인증서는 실패로 단정하지 않는다. Tomcat 계정만 읽게 둔 정상 구성일 수 있다. */
    private InstallationFinding certificate(Element connector, String label) {
        var declared = elements(connector, "Certificate");
        if (declared.isEmpty()) {
            return failed("CERTIFICATE", label + " Connector에 Certificate 항목이 없습니다.");
        }
        try {
            var certificate = read(declared.getFirst());
            Instant until = certificate.getNotAfter().toInstant();
            if (certificate.getSubjectAlternativeNames() == null) {
                return failed("CERTIFICATE", label + " 인증서에 접속 이름(SAN)이 없습니다.");
            }
            if (until.isBefore(Instant.now())) {
                return failed("CERTIFICATE", label + " 인증서가 만료되었습니다.");
            }
            return until.isBefore(Instant.now().plus(RENEWAL)) ? warned("CERTIFICATE", label + " 인증서가 30일 안에 만료됩니다.")
                    : passed("CERTIFICATE", label + " 인증서");
        } catch (IOException | GeneralSecurityException | RuntimeException unreadable) {
            return warned("CERTIFICATE", label + " 인증서를 읽지 못했습니다. Tomcat 계정으로 실행하면 유효 기간까지 확인합니다.");
        }
    }

    private X509Certificate read(Element certificate) throws IOException, GeneralSecurityException {
        String pem = text(certificate, "certificateFile");
        if (!pem.isEmpty()) {
            try (var stream = Files.newInputStream(path(pem))) {
                return (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(stream);
            }
        }
        String secret = text(certificate, "certificateKeystorePasswordFile");
        char[] password = (secret.isEmpty() ? text(certificate, "certificateKeystorePassword")
                : Files.readString(path(secret), StandardCharsets.UTF_8).strip()).toCharArray();
        String type = text(certificate, "certificateKeystoreType");
        var store = KeyStore.getInstance(type.isEmpty() ? "PKCS12" : type);
        try (var stream = Files.newInputStream(path(text(certificate, "certificateKeystoreFile")))) {
            store.load(stream, password);
        }
        String alias = text(certificate, "certificateKeyAlias");
        return (X509Certificate) store.getCertificate(alias.isEmpty() ? store.aliases().nextElement() : alias);
    }

    /** 잠깐 열었다 닫아 다른 프로그램과 겹치는지 본다. 이미 실행 중인 JAG도 같은 결과라 경고로 둔다. */
    private static InstallationFinding available(InetAddress address, int port, String label) {
        try (var socket = new ServerSocket()) {
            socket.bind(new InetSocketAddress(address, port), 1);
            return passed("PORT", label + " 포트 " + port + " 사용 가능");
        } catch (IOException | SecurityException taken) {
            return warned("PORT", label + " 포트 " + port + "를 열 수 없습니다. JAG가 이미 실행 중이 아니라면 주소와 다른 프로그램을 확인하십시오.");
        }
    }

    private Path path(String value) {
        var path = Path.of(value.replace("${catalina.base}", base.toString()).replace("${catalina.home}", home.toString()));
        return path.isAbsolute() ? path : base.resolve(path);
    }

    private static String text(Element element, String attribute) {
        return element.getAttribute(attribute).strip();
    }

    private static List<Element> elements(Element root, String name) {
        NodeList found = root.getElementsByTagName(name);
        return IntStream.range(0, found.getLength()).mapToObj(index -> (Element) found.item(index)).toList();
    }

    /** 외부 엔티티와 DOCTYPE을 읽지 않는다. 설정 파일이 바뀌어도 점검 명령이 다른 파일을 열지 않게 한다. */
    private static Element parse(Path file) throws IOException, SAXException, ParserConfigurationException {
        var factory = DocumentBuilderFactory.newInstance();
        factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        try (var stream = Files.newInputStream(file)) {
            return factory.newDocumentBuilder().parse(stream).getDocumentElement();
        }
    }
}
