package io.utililabs.jag.bootstrap.setup;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.InstallationFinding.failed;
import static io.utililabs.jag.configuration.InstallationFinding.of;
import static io.utililabs.jag.configuration.InstallationFinding.passed;
import static io.utililabs.jag.configuration.InstallationFinding.warned;

import java.io.IOException;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.time.Duration;
import java.util.List;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLException;
import javax.net.ssl.TrustManagerFactory;
import io.utililabs.jag.bootstrap.node.NodeRole;
import io.utililabs.jag.configuration.InstallationFinding;
import io.utililabs.jag.configuration.InstanceRecovery.Instance;
import io.utililabs.jag.configuration.NodeSettings;
import org.springframework.core.env.Environment;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/**
 * 배포한 인스턴스가 실제로 응답하는지 확인한다. 상태 확인과 화면 첫 페이지만 부르고 업무 거래는 보내지 않는다.
 * 인증서와 접속 이름을 브라우저와 같은 규칙으로 검증하며 검증을 끄는 방법은 없다.
 */
final class DeploymentInspection {
    private final Environment env;
    private final SetupReport report;
    private final String host;
    private final RestClient client;

    DeploymentInspection(Environment env, SetupReport report, String host, String authority) {
        this.env = env;
        this.report = report;
        this.host = host;
        this.client = RestClient.builder().requestFactory(new VerifiedRequests(trust(authority))).build();
    }

    /** 등록된 인스턴스와 이 서버의 포트를 차례로 확인한다. */
    void inspect(List<Instance> instances) {
        instances.forEach(instance -> report.add(describe(instance)));
        String name = env.getProperty("jag.instance.id", NodeSettings.SINGLE).strip();
        var here = instances.stream().filter(instance -> instance.alive() && instance.name().equalsIgnoreCase(name)).findFirst();
        if (here.isEmpty()) {
            report.add(failed("DEPLOYMENT", "이 서버의 인스턴스 " + name + "가 실행 중이 아닙니다. WAR를 배포하고 Tomcat을 기동하십시오."));
            return;
        }
        if (!here.get().ready() || !here.get().current()) {
            report.add(failed("DEPLOYMENT", "현재 인스턴스의 준비 상태와 운영 설정 적용 세대가 일치하지 않습니다."));
        }
        for (NodeRole role : NodeRole.read(env).stream().sorted().toList()) {
            connector(role, here.get().contextPath());
        }
    }

    private static InstallationFinding describe(Instance instance) {
        String title = "인스턴스 " + instance.name() + " " + instance.version();
        if (!instance.alive()) {
            return warned("INSTANCE", title + " · 중지됨");
        }
        return instance.ready() && instance.current() ? passed("INSTANCE", title + " · 준비됨 · 설정 일치")
                : warned("INSTANCE", title + " · " + (instance.ready() ? "설정을 아직 맞추지 못함" : "준비되지 않음"));
    }

    private void connector(NodeRole role, String context) {
        boolean admin = role == NodeRole.ADMIN;
        String label = admin ? "관리" : "업무";
        String address = host != null ? host : role.address(env).getHostAddress();
        String base = "https://" + (address.contains(":") ? "[" + address + "]" : address) + ":" + role.port(env) + context;
        var live = call(base + "/health/live", label);
        if (live == null) {
            return;
        }
        report.add(of("LIVENESS", live == 200, label + " 포트 응답", label + " 포트가 JAG가 아닌 응답을 돌려줍니다: " + live));
        Integer ready = call(base + "/health/ready", label);
        report.add(of("READINESS", Integer.valueOf(200).equals(ready), label + " 포트 준비됨",
                label + " 포트가 준비되지 않았습니다. 인스턴스 관리 화면이나 gateway 로그에서 이유를 확인하십시오."));
        // 한 포트에서 다른 평면의 경로가 열리면 네트워크를 나눠도 관리 화면이 업무망에 드러난다.
        Integer crossed = call(base + (admin ? "/gateway/" : "/admin/ui/"), label);
        report.add(of("ISOLATION", Integer.valueOf(404).equals(crossed), label + " 포트에서 " + (admin ? "업무" : "관리") + " 경로 차단",
                label + " 포트에서 " + (admin ? "업무" : "관리") + " 경로가 열려 있습니다."));
        if (admin) {
            Integer page = call(base + "/admin/ui/", label);
            report.add(of("CONSOLE", Integer.valueOf(200).equals(page), "관리 화면 " + base + "/admin/ui/", "관리 화면을 열 수 없습니다: " + page));
        }
    }

    /** 응답 코드를 돌려준다. 연결하지 못하면 이유를 항목으로 남기고 null을 준다. */
    private Integer call(String uri, String label) {
        try {
            var request=client.get();
            request.uri(requireNonNull(uri));
            return request.exchange((_, response) -> response.getStatusCode().value());
        } catch (ResourceAccessException failure) {
            report.add(failed("CONNECTOR", label + " 포트에 접속하지 못했습니다. " + reason(failure)));
            return null;
        }
    }

    private static String reason(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SSLException) {
                return "인증서를 확인하십시오. --host에는 인증서에 있는 이름을, --ca에는 발급 기관 인증서 파일을 적습니다.";
            }
            if (cause instanceof ConnectException) {
                return "Tomcat이 이 주소와 포트를 열지 않았습니다.";
            }
        }
        return "주소와 방화벽을 확인하십시오.";
    }

    private static SSLContext trust(String authority) {
        try {
            if (authority == null) {
                return SSLContext.getDefault();
            }
            var store = KeyStore.getInstance(KeyStore.getDefaultType());
            store.load(null, null);
            try (var stream = Files.newInputStream(Path.of(authority))) {
                int index = 0;
                for (var certificate : CertificateFactory.getInstance("X.509").generateCertificates(stream)) {
                    store.setCertificateEntry("ca-" + index++, certificate);
                }
            }
            var trust = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            trust.init(store);
            var context = SSLContext.getInstance("TLS");
            context.init(null, trust.getTrustManagers(), null);
            return context;
        } catch (IOException | GeneralSecurityException unreadable) {
            throw new SetupRefused("CA_FILE", "--ca 파일을 읽을 수 없습니다. PEM 형식의 발급 기관 인증서를 지정하십시오.");
        }
    }

    /** 이름 검증은 JDK 기본 규칙을 그대로 쓴다. 다른 주소로 옮겨 가지 않게 리디렉션은 따르지 않는다. */
    private static final class VerifiedRequests extends SimpleClientHttpRequestFactory {
        private final SSLContext context;

        VerifiedRequests(SSLContext context) {
            this.context = context;
            setConnectTimeout(requireNonNull(Duration.ofSeconds(5)));
            setReadTimeout(requireNonNull(Duration.ofSeconds(5)));
        }

        @Override
        protected void prepareConnection(@NonNull HttpURLConnection connection, @NonNull String method) throws IOException {
            super.prepareConnection(connection, method);
            connection.setInstanceFollowRedirects(false);
            ((HttpsURLConnection) connection).setSSLSocketFactory(context.getSocketFactory());
        }
    }
}
