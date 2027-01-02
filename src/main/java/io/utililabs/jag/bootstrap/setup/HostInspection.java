package io.utililabs.jag.bootstrap.setup;

import static java.util.Objects.requireNonNull;
import static io.utililabs.jag.configuration.InstallationFinding.failed;
import static io.utililabs.jag.configuration.InstallationFinding.of;
import static io.utililabs.jag.configuration.InstallationFinding.passed;
import static io.utililabs.jag.configuration.InstallationFinding.warned;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import io.utililabs.jag.admin.AdminKeyInspection;
import io.utililabs.jag.bootstrap.node.FeatureModule;
import org.springframework.jdbc.core.simple.JdbcClient;
import javax.sql.DataSource;
import io.utililabs.jag.bootstrap.node.NodeRole;
import io.utililabs.jag.bootstrap.node.NodeSettingsReader;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.InstallationFinding;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import org.springframework.core.env.Environment;

/** DB에 연결하지 않고 이 서버에서 확인할 수 있는 항목을 점검한다. 저널 위치에 만든 시험 파일은 바로 지운다. */
final class HostInspection {
    /** DB가 잠시 멈춰도 거래 기록을 쌓을 수 있는 최소 여유다. 실제 크기는 거래량에 맞춰 정한다. */
    private static final long JOURNAL_MINIMUM = 1L << 30;
    private static final List<String> REQUIRED = List.of("jag.environment", "spring.datasource.url", "jag.setup.schema",
            "jag.setup.root-certificate", "spring.datasource.username", "spring.datasource.password",
            "jag.setup.migration.username", "jag.setup.migration.password");
    private static final List<String> KEYS = List.of("jag.keys.store", "jag.keys.password");
    private final Environment env;
    private MfaProtection mfa;
    private PersonalDataProtection personal;
    private final SetupReport report;

    HostInspection(Environment env, SetupReport report) {
        this.env = env;
        this.report = report;
    }

    /** 빠진 필수 설정을 한 번에 알린다. 값은 표시하지 않는다. */
    static List<String> missing(Environment env) {
        boolean admin = env.getProperty("jag.node.roles", "ADMIN").contains(NodeRole.ADMIN.name());
        return Stream.concat(REQUIRED.stream(), admin ? KEYS.stream() : Stream.empty())
                .filter(key -> env.getProperty(requireNonNull(key), "").isBlank()).toList();
    }

    /** 필수 설정이 모두 있고 환경 이름이 맞을 때만 다음 점검으로 넘어간다. */
    boolean settings() {
        try {
            NodeRole.read(env);
        } catch (IllegalArgumentException invalid) {
            report.add(failed("ROLES", "jag.node.roles에는 GATEWAY와 ADMIN을 중복 없이 지정하십시오."));
            return false;
        }
        var missing = missing(env);
        report.add(of("SETTINGS", missing.isEmpty(), "필수 설정", "설정이 없습니다: " + String.join(", ", missing)));
        if (!missing.isEmpty()) {
            return false;
        }
        boolean known = Stream.of(DeploymentEnvironment.values()).anyMatch(item -> item.name().equals(env.getProperty("jag.environment")));
        if (!known) {
            report.add(failed("ENVIRONMENT", "jag.environment는 DEV, TEST, PROD 중 하나입니다."));
        }
        return known;
    }

    /** 실행 환경, 역할, 저널 위치, 보호 키를 차례로 확인한다. 한 항목이 실패해도 나머지를 계속 본다. */
    void inspect(DeploymentEnvironment environment) {
        int feature = Runtime.version().feature();
        report.add(of("JAVA", feature == 25, "Java " + Runtime.version(), "Java 25가 필요합니다. 지금은 " + feature + "입니다."));
        report.add(of("CHARSET", Charset.defaultCharset().equals(StandardCharsets.UTF_8), "기본 문자셋 UTF-8",
                "기본 문자셋이 UTF-8이 아닙니다. 실행 래퍼 jag를 쓰십시오."));
        modules();
        NodeSettings node = node();
        if (node != null) {
            report.add(journal(node.directory()));
        }
        if (NodeRole.read(env).contains(NodeRole.ADMIN)) {
            report.add(keys(environment));
        }
    }

    private void modules() {
        try {
            var modules = FeatureModule.configured(env);
            report.add(passed("MODULES", "기능 모듈 " + modules.stream().map(value -> value.name()).sorted().collect(Collectors.joining(", "))));
        } catch (IllegalArgumentException invalid) {
            report.add(failed("MODULES", "jag.modules.enabled를 확인하십시오. FILE·JDBC에는 JOB, EDI에는 FILE이 필요합니다."));
        }
    }

    private NodeSettings node() {
        try {
            var node = NodeSettingsReader.read(env, "", "");
            report.add(passed("INSTANCE", "인스턴스 " + node.name() + " · 역할 " + NodeRole.read(env).stream().map(value -> value.name()).sorted()
                    .collect(Collectors.joining(", "))));
            return node;
        } catch (IllegalArgumentException | IllegalStateException invalid) {
            // 이 규칙들의 메시지에는 설정 키와 형식만 들어간다.
            report.add(failed("INSTANCE", invalid instanceof NumberFormatException ? "포트 설정은 숫자여야 합니다." : invalid.getMessage()));
            return null;
        }
    }

    /** 디렉터리가 아직 없으면 만들지 않고 가장 가까운 상위 디렉터리에 써 본다. */
    private static InstallationFinding journal(Path directory) {
        Path existing = directory;
        while (existing != null && !Files.isDirectory(existing)) {
            existing = existing.getParent();
        }
        if (existing == null) {
            return failed("JOURNAL", "저널 위치의 드라이브나 상위 디렉터리가 없습니다: " + directory);
        }
        Path probe = null;
        try {
            probe = Files.createTempFile(existing, ".jag-check", null);
            try (var channel = FileChannel.open(probe, StandardOpenOption.WRITE)) {
                channel.write(ByteBuffer.wrap(new byte[4096]));
                channel.force(true);
            }
            long free = Files.getFileStore(existing).getUsableSpace();
            String size = (free >> 20) + " MiB";
            return free < JOURNAL_MINIMUM ? failed("JOURNAL", "저널 위치의 여유 공간이 부족합니다(" + size + "). 1 GiB 이상 필요합니다: " + directory)
                    : warned("JOURNAL", "저널 위치에 쓸 수 있습니다(여유 " + size + "). RAID1 같은 이중화 저장소인지 확인하십시오: " + directory);
        } catch (IOException | SecurityException failure) {
            return failed("JOURNAL", "저널 위치에 쓸 수 없습니다. Tomcat 계정의 쓰기 권한을 확인하십시오: " + directory);
        } finally {
            discard(probe);
        }
    }

    private static void discard(Path probe) {
        try {
            if (probe != null) {
                Files.deleteIfExists(probe);
            }
        } catch (IOException ignored) {
            // 다른 프로그램이 잠깐 잡고 있으면 종료할 때 지운다.
            probe.toFile().deleteOnExit();
        }
    }

    /** 기존 DB를 대상으로 할 때만 파일에서 읽은 버전과 DB의 보호 값을 함께 확인한다. */
    void verifyStoredKeys(DataSource source, DeploymentEnvironment environment) {
        if (!NodeRole.read(env).contains(NodeRole.ADMIN)) return;
        if (mfa == null || personal == null) report.add(keys(environment));
        if (mfa != null && personal != null) {
            report.add(new AdminKeyInspection(JdbcClient.create(requireNonNull(source)), mfa, personal).inspect());
        }
    }

    private InstallationFinding keys(DeploymentEnvironment environment) {
        try {
            mfa = MfaProtection.load(env, environment);
            personal = PersonalDataProtection.load(env, environment);
            return passed("KEYS", "관리자 보호 키");
        } catch (RuntimeException invalid) {
            return failed("KEYS", "키 파일을 읽을 수 없습니다. jag.keys.store 위치와 암호, 키 버전을 확인하십시오.");
        }
    }
}
