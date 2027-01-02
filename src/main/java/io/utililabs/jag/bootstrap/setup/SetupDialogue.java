package io.utililabs.jag.bootstrap.setup;

import static java.util.Objects.requireNonNull;
import java.io.Console;
import java.io.IOException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Predicate;
import io.utililabs.jag.keymaterial.ProtectionKeyFile;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * 처음 설치할 때 빠진 설정만 물어 채운다. 이미 정한 값은 다시 묻지 않고 그대로 쓴다. 비밀은 화면에 보이지 않게 받는다.
 * 입력한 값은 이 명령에서 바로 쓰고, 설치 계정을 뺀 나머지를 보호된 설정 파일로 저장해 Tomcat도 같은 값을 읽게 한다.
 */
final class SetupDialogue {
    private static final String ALL_MODULES = "GATEWAY,TCP,KAFKA,RABBITMQ,JOB,FILE,JDBC,EDI";
    private static final String DATABASE = "[A-Za-z0-9.,:_\\[\\]\\-]+/[A-Za-z0-9_\\-]+";
    private final Console console = System.console();
    private final ConfigurableEnvironment env;
    private final Map<String, String> answers = new LinkedHashMap<>();
    private final Map<String, Object> applied = new LinkedHashMap<>();

    private SetupDialogue(ConfigurableEnvironment env) {
        this.env = env;
        env.getPropertySources().addFirst(new MapPropertySource("setup-dialogue", requireNonNull(applied)));
    }

    /** 빠진 필수 설정이 없으면 아무것도 묻지 않는다. 저장을 거절하면 입력한 값은 이번 실행에만 쓴다. */
    static void complete(ConfigurableEnvironment env, boolean trial) {
        if (HostInspection.missing(env).isEmpty()) {
            return;
        }
        var dialogue = new SetupDialogue(env);
        dialogue.console.printf("%n빠진 설정을 입력합니다. [ ] 안의 값을 그대로 쓰려면 Enter를 누르십시오.%n%n");
        dialogue.place(trial);
        if (trial && "PROD".equals(env.getProperty("jag.environment"))) {
            throw new SetupRefused("PROFILE_NOT_ALLOWED", "운영 환경에는 시험용 Quick Start를 설치할 수 없습니다.");
        }
        dialogue.database();
        dialogue.keys();
        if (!dialogue.answers.isEmpty()) dialogue.save();
    }

    private void place(boolean trial) {
        ask("jag.environment", "환경 — DEV 개발, TEST 검증, PROD 운영", trial ? "TEST" : null, value -> value.matches("DEV|TEST|PROD"));
        ask("jag.node.roles", "역할 — 겸용 GATEWAY,ADMIN · 업무 전용 GATEWAY · 관리 전용 ADMIN", "GATEWAY,ADMIN",
                value -> value.matches("GATEWAY|ADMIN|GATEWAY,ADMIN|ADMIN,GATEWAY"));
        ask("jag.instance.id", "인스턴스 ID — 2대 이상이면 서버마다 다르게", "DEFAULT", value -> value.matches("[A-Za-z0-9][A-Za-z0-9_-]{0,31}"));
        if (trial && !env.containsProperty("jag.modules.enabled")) {
            answers.put("jag.modules.enabled", ALL_MODULES);
            applied.put("jag.modules.enabled", ALL_MODULES);
        }
    }

    private void database() {
        if (env.getProperty("spring.datasource.url", "").isBlank()) {
            String address = prompt("DB 주소 — 인증서에 있는 호스트:포트/DB 이름 (예: db.example.com:5432/jag)", null, value -> value.matches(DATABASE));
            keep("spring.datasource.url", "jdbc:postgresql://" + address);
        }
        ask("jag.setup.schema", "JAG 전용 스키마", "jag", value -> value.matches("[a-z_][a-z0-9_]{0,62}"));
        ask("jag.setup.root-certificate", "DB 서버 인증서를 발급한 CA 파일의 절대 경로", null, SetupDialogue::readable);
        ask("spring.datasource.username", "실행 계정", "jag_runtime", value -> value.matches("[a-z_][a-z0-9_]{0,62}"));
        secret("spring.datasource.password", "실행 계정 비밀번호", true);
        // 설치 계정은 저장하지 않는다. 운영 서버가 테이블을 바꿀 수 있는 자격을 갖지 않게 한다.
        if (env.getProperty("jag.setup.migration.username", "").isBlank()) {
            applied.put("jag.setup.migration.username", prompt("설치 계정 — 저장하지 않음", "jag_owner", value -> value.matches("[a-z_][a-z0-9_]{0,62}")));
        }
        secret("jag.setup.migration.password", "설치 계정 비밀번호 — 저장하지 않음", false);
    }

    private void keys() {
        if (!env.getProperty("jag.node.roles", "ADMIN").contains("ADMIN")) {
            return;
        }
        ask("jag.keys.store", "관리자 정보를 보호하는 키 파일의 절대 경로. 없으면 새로 만듭니다", null, value -> Path.of(value).isAbsolute());
        Path file = Path.of(env.getRequiredProperty("jag.keys.store"));
        boolean fresh = Files.notExists(file);
        secret("jag.keys.password", fresh ? "새 키 파일의 암호 — " + ProtectionKeyFile.MIN_PASSWORD + "자 이상" : "키 파일의 암호", true);
        if (fresh) {
            create(file);
        }
    }

    private void create(Path file) {
        char[] password = env.getRequiredProperty("jag.keys.password").toCharArray();
        try {
            ProtectionKeyFile.create(file, password);
            console.printf("키 파일을 만들었습니다: %s%n키 파일과 암호를 잃으면 저장한 비밀과 개인정보를 되살릴 수 없습니다. DB와 다른 곳에 백업하십시오.%n%n", file);
        } catch (IOException failure) {
            throw new SetupRefused("KEY_FILE", "키 파일을 만들 수 없습니다. 경로의 쓰기 권한을 확인하십시오.");
        } catch (IllegalArgumentException invalid) {
            throw new SetupRefused("KEY_FILE", invalid.getMessage());
        } finally {
            Arrays.fill(password, '\0');
        }
    }

    private void save() {
        var file = SettingsFile.location(env);
        String answer = prompt("입력한 설정을 저장할 파일. 저장하지 않으려면 - 를 입력", file.toString(), value -> value.equals("-") || Path.of(value).isAbsolute());
        if (answer.equals("-")) {
            return;
        }
        file = Path.of(answer);
        try {
            SettingsFile.write(file, answers);
            console.printf("저장했습니다: %s%nTomcat도 같은 파일을 읽도록 setenv에 추가하십시오: SPRING_CONFIG_ADDITIONAL_LOCATION=file:%s/%n%n",
                    file, file.getParent().toString().replace('\\', '/'));
        } catch (FileAlreadyExistsException exists) {
            throw new SetupRefused("SETTINGS_FILE", "이미 있는 파일은 바꾸지 않습니다. 다른 경로를 쓰거나 그 파일에 빠진 설정을 직접 추가하십시오: " + file);
        } catch (IOException failure) {
            throw new SetupRefused("SETTINGS_FILE", "설정 파일을 저장할 수 없습니다. 경로의 쓰기 권한을 확인하십시오: " + file);
        }
    }

    private void ask(String key, String label, String suggestion, Predicate<String> valid) {
        if (env.getProperty(requireNonNull(key), "").isBlank()) {
            keep(key, prompt(label, suggestion, valid));
        }
    }

    private void keep(String key, String value) {
        answers.put(key, value);
        applied.put(key, value);
    }

    private String prompt(String label, String suggestion, Predicate<String> valid) {
        while (true) {
            String line = console.readLine("%s%s: ", label, suggestion == null ? "" : " [" + suggestion + "]");
            if (line == null) {
                throw new SetupRefused("CANCELLED", "입력이 취소되었습니다. DB 변경은 시작하지 않았습니다.");
            }
            String value = line.isBlank() && suggestion != null ? suggestion : line.strip();
            if (!value.isEmpty() && accepted(valid, value)) {
                return value;
            }
            console.printf("  입력 형식을 확인하십시오.%n");
        }
    }

    private static boolean accepted(Predicate<String> valid, String value) {
        try {
            return valid.test(value);
        } catch (IllegalArgumentException invalidPath) {
            return false;
        }
    }

    private void secret(String key, String label, boolean saved) {
        if (!env.getProperty(requireNonNull(key), "").isBlank()) {
            return;
        }
        char[] value = console.readPassword("%s: ", label);
        if (value == null || value.length == 0) {
            throw new SetupRefused("CANCELLED", "입력이 취소되었습니다. DB 변경은 시작하지 않았습니다.");
        }
        String text = new String(value);
        Arrays.fill(value, '\0');
        applied.put(key, text);
        if (saved) {
            answers.put(key, text);
        }
    }

    private static boolean readable(String value) {
        var path = Path.of(value);
        return path.isAbsolute() && Files.isReadable(path);
    }
}
