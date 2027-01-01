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
            Map.entry("jag.environment", "환경. DEV 개발, TEST 검증, PROD 운영. 설치한 DB의 환경과 같아야 한다."),
            Map.entry("jag.node.roles", "이 서버의 역할. 겸용 GATEWAY,ADMIN, 업무 전용 GATEWAY, 관리 전용 ADMIN."),
            Map.entry("jag.instance.id", "인스턴스 ID. 거래 ID에 들어간다. 2대 이상이면 서버마다 다르게 정한다."),
            Map.entry("jag.modules.enabled", "켠 기능 모듈. 같은 환경의 모든 서버가 같은 값을 쓴다."),
            Map.entry("spring.datasource.url", "DB 주소. 서버 인증서에 있는 호스트 이름을 쓴다."),
            Map.entry("jag.setup.schema", "JAG 전용 스키마."),
            Map.entry("jag.setup.root-certificate", "DB 서버 인증서를 발급한 CA 파일의 절대 경로."),
            Map.entry("spring.datasource.username", "실행 계정. 테이블을 만들 권한이 없어야 한다."),
            Map.entry("spring.datasource.password", "실행 계정 비밀번호. 비밀 저장소를 쓰면 이 줄을 지우고 환경 변수로 주입한다."),
            Map.entry("jag.keys.store", "관리자 정보를 보호하는 키 파일. DB와 다른 곳에 백업한다."),
            Map.entry("jag.keys.password", "키 파일의 암호. 비밀 저장소를 쓰면 이 줄을 지우고 환경 변수로 주입한다."));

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
