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
import java.util.Arrays;
import java.util.List;
import java.util.jar.JarFile;
import java.util.stream.Collectors;
import io.utililabs.jag.bootstrap.node.NodeRole;
import io.utililabs.jag.bootstrap.node.TomcatConnectors;

import static io.utililabs.jag.bootstrap.node.TomcatConnectors.elements;
import static io.utililabs.jag.bootstrap.node.TomcatConnectors.text;
import io.utililabs.jag.configuration.InstallationFinding;
import org.springframework.core.env.Environment;
import org.w3c.dom.Element;

/**
 * 외부 Tomcat의 버전과 server.xml이 이 인스턴스의 역할과 맞는지 읽기만 한다. 파일을 고치지 않고 어느 값을 바꿀지 알린다.
 * 인증서는 유효 기간과 접속 이름이 있는지 확인하고, 비밀번호와 개인키는 결과에 넣지 않는다.
 */
final class TomcatInspection {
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
        String base = option != null ? option : env.getProperty("catalina.base", env.getProperty("CATALINA_BASE", env.getProperty("CATALINA_HOME", "")));
        if (base.isBlank()) {
            return List.of(warned("TOMCAT", "Tomcat 설정은 확인하지 못했습니다. --tomcat에 CATALINA_BASE 경로를 적으면 포트와 인증서까지 확인합니다."));
        }
        var inspection = new TomcatInspection(env, Path.of(env.getProperty("catalina.home", env.getProperty("CATALINA_HOME", base))), Path.of(base));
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
            server = TomcatConnectors.read(base);
            TomcatConnectors.validate(server, env);
        } catch (IllegalArgumentException broken) {
            findings.add(failed("CONNECTOR", broken.getMessage()));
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
            findings.add(passed("CONNECTOR", label + " 포트 " + port + " HTTPS"));
            var certificates = elements(connector.get(), "Certificate");
            if (certificates.isEmpty()) findings.add(failed("CERTIFICATE", label + " Connector에 Certificate 항목이 없습니다."));
            certificates.forEach(item -> findings.add(certificate(item, label)));
            findings.add(available(role.address(env), port, label));
        }
        if (!open.isEmpty()) {
            findings.add(warned("CONNECTOR", "JAG가 쓰지 않는 포트가 열려 있습니다: "
                    + open.stream().map(item -> text(item, "port")).collect(Collectors.joining(", ")) + ". 필요 없으면 server.xml에서 지우십시오."));
        }
    }

    /** 이 계정이 읽을 수 없는 인증서는 실패로 단정하지 않는다. Tomcat 계정만 읽게 둔 정상 구성일 수 있다. */
    private InstallationFinding certificate(Element item, String label) {
        try {
            var certificate = read(item);
            if (certificate == null) return failed("CERTIFICATE", label + " 인증서 별칭을 확인하십시오.");
            if (certificate.getNotBefore().toInstant().isAfter(Instant.now())) {
                return failed("CERTIFICATE", label + " 인증서 유효 기간이 시작되지 않았습니다.");
            }
            Instant until = certificate.getNotAfter().toInstant();
            var names = certificate.getSubjectAlternativeNames();
            if (names == null || names.stream().noneMatch(name -> name.size() >= 2
                    && (Integer.valueOf(2).equals(name.getFirst()) || Integer.valueOf(7).equals(name.getFirst())))) {
                return failed("CERTIFICATE", label + " 인증서에 접속 이름(SAN)이 없습니다.");
            }
            if (until.isBefore(Instant.now())) {
                return failed("CERTIFICATE", label + " 인증서가 만료되었습니다.");
            }
            return until.isBefore(Instant.now().plus(RENEWAL)) ? warned("CERTIFICATE", label + " 인증서가 30일 안에 만료됩니다.")
                    : passed("CERTIFICATE", label + " 인증서");
        } catch (java.nio.file.AccessDeniedException | SecurityException unreadable) {
            return warned("CERTIFICATE", label + " 인증서를 읽지 못했습니다. Tomcat 계정으로 실행하면 유효 기간까지 확인합니다.");
        } catch (IOException | GeneralSecurityException | RuntimeException invalid) {
            return failed("CERTIFICATE", label + " 인증서 파일·형식·별칭·비밀번호 설정을 확인하십시오.");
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
        try {
            String type = text(certificate, "certificateKeystoreType");
            var store = KeyStore.getInstance(type.isEmpty() ? "PKCS12" : type);
            try (var stream = Files.newInputStream(path(text(certificate, "certificateKeystoreFile")))) {
                store.load(stream, password);
            }
            String alias = text(certificate, "certificateKeyAlias");
            if (alias.isEmpty()) {
                var aliases = store.aliases();
                while (aliases.hasMoreElements()) {
                    String candidate = aliases.nextElement();
                    if (store.isKeyEntry(candidate)) {
                        alias = candidate;
                        break;
                    }
                }
            }
            return !alias.isEmpty() && store.isKeyEntry(alias) ? (X509Certificate) store.getCertificate(alias) : null;
        } finally {
            Arrays.fill(password, (char) 0);
        }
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

}
