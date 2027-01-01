package io.utililabs.jag.bootstrap.setup;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** 명령 하나와 그 명령이 받는 인자다. 무인 변경은 대상과 명령을 모두 지정해야 하며, 모르는 인자는 전부 거절한다. */
public record SetupOptions(Command command, Map<String, String> values) {
    static final String MFA = "--mfa";
    static final String SETUP_LINK = "--setup-link";
    static final String PROFILE = "--profile";
    static final String BACKUP = "--backup-ref";
    static final String DRAIN = "--drain-ref";
    static final String INSTANCE = "--instance";
    static final String REASON = "--reason";
    static final String OPERATOR = "--operator";
    static final String TOMCAT = "--tomcat";
    static final String HOST = "--host";
    static final String CA = "--ca";
    private static final String JSON = "--json";
    private static final String TARGET = "--target";
    private static final String APPROVE = "--approve";
    private static final int MAX_VALUE = 500;

    /** 허용 명령과 중복 없는 인자를 검사한다. 잘못된 인자와 비밀 입력은 거절한다. */
    public static SetupOptions parse(String[] args) {
        if (args.length < 2 || !"setup".equals(args[0])) {
            throw new IllegalArgumentException("명령을 확인하십시오.");
        }
        var command = Command.valueOf(args[1].toUpperCase(Locale.ROOT));
        var values = new HashMap<String, String>();
        for (int i = 2; i < args.length; i++) {
            String key = args[i];
            if (JSON.equals(key) && values.putIfAbsent(key, "true") == null) {
                continue;
            }
            if (!command.accepts(key) || ++i == args.length || args[i].startsWith("--") || !safe(args[i])
                    || values.putIfAbsent(key, args[i].strip()) != null) {
                throw new IllegalArgumentException(key);
            }
        }
        if (!values.keySet().containsAll(command.required) || !"quickstart".equals(values.getOrDefault(PROFILE, "quickstart"))) {
            throw new IllegalArgumentException("필수 인자를 확인하십시오.");
        }
        if (!Set.of("required", "optional").contains(values.getOrDefault(MFA, "required"))
                || !Set.of("email", "handover").contains(values.getOrDefault(SETUP_LINK, "email"))) {
            throw new IllegalArgumentException("--mfa required|optional, --setup-link email|handover 중에서 선택하십시오.");
        }
        return new SetupOptions(command, Map.copyOf(values));
    }

    /** 감사와 화면에 그대로 남는 값이라 줄바꿈과 제어 문자를 받지 않는다. */
    private static boolean safe(String value) {
        return !value.isBlank() && value.length() <= MAX_VALUE && value.chars().noneMatch(Character::isISOControl);
    }

    /** 지정하지 않은 인자는 null이다. */
    String value(String key) {
        return values.get(key);
    }

    boolean json() {
        return values.containsKey(JSON);
    }

    boolean trial() {
        return values.containsKey(PROFILE);
    }

    /** 화면에서 묻고 답할 수 있는 실행이면 참이다. 대상이나 승인을 인자로 준 무인 실행에서는 묻지 않는다. */
    boolean interactive() {
        var console = System.console();
        return console != null && console.isTerminal() && !json() && !values.containsKey(TARGET) && !values.containsKey(APPROVE);
    }

    /** 명시한 대상·명령이 일치하거나 대화형 확인을 거친 경우에만 변경을 승인한다. */
    boolean confirmed(String target) {
        if (!interactive()) {
            return target.equals(values.get(TARGET)) && command.code().equals(values.get(APPROVE));
        }
        String expected = command.code() + " " + target;
        return expected.equals(System.console().readLine("실행하려면 '%s'을 입력하십시오: ", expected));
    }

    /** 설치 명령의 종류와 각 명령이 받는 인자다. */
    public enum Command {
        CHECK(false, Set.of(TOMCAT), Set.of()),
        STATUS(false, Set.of(), Set.of()),
        VERIFY(false, Set.of(HOST, CA), Set.of()),
        INIT(true, Set.of(PROFILE, TOMCAT, MFA, SETUP_LINK), Set.of()),
        UPGRADE(true, Set.of(BACKUP, DRAIN), Set.of(BACKUP, DRAIN)),
        TAKEOVER(true, Set.of(INSTANCE, REASON, OPERATOR), Set.of(INSTANCE, REASON, OPERATOR)),
        RECOVER(true, Set.of(BACKUP, REASON, OPERATOR), Set.of(BACKUP, REASON, OPERATOR));

        private final boolean write;
        private final Set<String> optional;
        private final Set<String> required;

        Command(boolean write, Set<String> optional, Set<String> required) {
            this.write = write;
            this.optional = optional;
            this.required = required;
        }

        boolean write() {
            return write;
        }

        String code() {
            return name().toLowerCase(Locale.ROOT);
        }

        private boolean accepts(String key) {
            return optional.contains(key) || write && (TARGET.equals(key) || APPROVE.equals(key));
        }
    }
}
