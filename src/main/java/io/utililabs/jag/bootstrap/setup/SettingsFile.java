package io.utililabs.jag.bootstrap.setup;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Map;
import java.util.Properties;
import java.util.stream.Collectors;
import io.utililabs.jag.shared.ProtectedFile;
import org.springframework.core.env.Environment;

/** 대화형 설치가 만드는 외부 설정 파일이다. 비밀번호가 들어가므로 소유자만 읽을 수 있게 만들고, 있는 파일은 바꾸지 않는다. */
final class SettingsFile {
    private static final String NAME = "application.properties";
    private static final Map<String, String> NOTES = Map.ofEntries(
            Map.entry("jag.environment", "설치 DB와 같은 환경을 지정한다. 개발은 DEV, 통합 검증은 TEST, 운영은 PROD다.\n# jag.environment=TEST"),
            Map.entry("jag.node.roles", "겸용은 GATEWAY,ADMIN이다. 역할을 분리하면 server.xml에서도 쓰지 않는 포트를 제거한다.\n# 업무 전용 jag.node.roles=GATEWAY\n# 관리 전용 jag.node.roles=ADMIN"),
            Map.entry("jag.instance.id", "영문·숫자로 시작하는 1~32자 ID. 단독은 DEFAULT, 여러 대는 서로 다른 ID와 저널 디렉터리를 쓴다.\n# jag.instance.id=JAG01"),
            Map.entry("jag.modules.enabled", "같은 환경의 모든 서버에 동일하게 지정한다. 사용 중인 모듈은 끌 수 없다.\n# HTTP 단독\n# jag.modules.enabled=GATEWAY\n# TCP·메시징 연계\n# jag.modules.enabled=GATEWAY,TCP,KAFKA,RABBITMQ\n# 파일·DB·EDI 처리 시 JOB이 필요하고 EDI는 FILE도 필요하다.\n# jag.modules.enabled=GATEWAY,JOB,FILE,JDBC,EDI"),
            Map.entry("spring.datasource.url", "PostgreSQL 17 주 서버 주소. 인증서에 포함된 호스트를 지정하고 접속 옵션이나 비밀번호를 붙이지 않는다.\n# spring.datasource.url=jdbc:postgresql://db.example.invalid:5432/jag"),
            Map.entry("jag.setup.schema", "실행 계정에 USAGE만 부여한 전용 스키마. public·공유 스키마는 쓰지 않는다.\n# jag.setup.schema=jag"),
            Map.entry("jag.setup.root-certificate", "DB 서버 인증서의 CA 파일 절대 경로. CA 변경 시 주 서버와 대기 서버를 함께 확인한다.\n# jag.setup.root-certificate=/etc/jag/db-ca.pem"),
            Map.entry("spring.datasource.username", "테이블 생성 권한이 없는 실행 계정이다. 설치 계정은 설치 명령에만 별도로 주입한다.\n# spring.datasource.username=jag_runtime"),
            Map.entry("spring.datasource.password", "실행 계정 비밀번호. 외부 주입 시 아래 키를 제거하고 SPRING_DATASOURCE_PASSWORD로 제공한다."),
            Map.entry("jag.keys.store", "관리자 정보를 보호하는 키 파일. 관리 역할에 필요하며 DB와 다른 곳에 백업한다.\n# jag.keys.store=/etc/jag/keys.p12"),
            Map.entry("jag.keys.password", "키 파일 암호. 외부 주입 시 아래 키를 제거하고 JAG_KEYS_PASSWORD로 제공한다."));

    private SettingsFile() {}

    /** 실행 래퍼가 읽는 위치를 그대로 쓴다. 따로 정하지 않았으면 실행한 디렉터리의 config 아래다. */
    static Path location(Environment env) {
        String configured = env.getProperty("spring.config.additional-location", "");
        for (String item : configured.split("[,;]")) {
            String place = item.strip().replaceFirst("^optional:", "");
            if (place.startsWith("file:") && place.endsWith("/")) {
                return Path.of(place.substring("file:".length())).toAbsolutePath().normalize().resolve(NAME);
            }
        }
        return Path.of("config", NAME).toAbsolutePath().normalize();
    }

    /** 값마다 용도를 적은 새 파일을 만든다. 같은 이름이 있으면 바꾸지 않고 예외를 던진다. */
    static void write(Path file, Map<String, String> values) throws IOException {
        // 설치 계정 등 실행 서버에 보관하면 안 되는 값은 호출자가 잘못 넘겨도 파일에 쓰지 않는다.
        if (!NOTES.keySet().containsAll(values.keySet())) {
            throw new IllegalArgumentException("실행 설정 파일에 저장할 수 없는 항목입니다.");
        }
        String body = values.entrySet().stream()
                .map(entry -> "# " + NOTES.getOrDefault(entry.getKey(), "") + "\n" + line(entry.getKey(), entry.getValue()) + "\n")
                .collect(Collectors.joining("\n"));
        ProtectedFile.create(file, ("# jag setup init이 만든 서버별 설정. 바꾼 뒤에는 이 서버를 다시 기동한다.\n"
                + "# 전체 항목과 선택지는 설정 참조(docs/config/configuration.md)에 있다.\n\n" + body).getBytes(StandardCharsets.UTF_8));
    }

    /** 역슬래시와 한글이 든 값을 properties 규칙대로 바꾼다. JDK의 쓰기 규칙을 그대로 쓴다. */
    private static String line(String key, String value) {
        var single = new Properties();
        single.setProperty(key, value);
        var buffer = new ByteArrayOutputStream();
        try {
            single.store(buffer, null);
        } catch (IOException impossible) {
            throw new IllegalStateException(impossible);
        }
        return buffer.toString(StandardCharsets.ISO_8859_1).lines().filter(text -> !text.startsWith("#")).findFirst().orElseThrow();
    }
}
