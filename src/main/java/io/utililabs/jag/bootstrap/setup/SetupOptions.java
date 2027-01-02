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
    static final String PATH = "--path";
    static final String BACKUP = "--backup-ref";
    static final String DRAIN = "--drain-ref";
    static final String INSTANCE = "--instance";
    static final String BOOT = "--boot";
    static final String FIRST = "--from-seq";
    static final String LAST = "--to-seq";
    static final String LOSS = "--loss";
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
        if (args.length < 2) throw new IllegalArgumentException("명령을 확인하십시오.");
        Command command;
        if ("journal".equals(args[0])) {
            command = switch (args[1]) {
                case "recover" -> Command.JOURNAL_RECOVER;
                case "confirm-gap" -> Command.JOURNAL_GAP;
                case "import" -> Command.JOURNAL_IMPORT;
                case "replay-held" -> Command.JOURNAL_REPLAY;
                default -> throw new IllegalArgumentException("저널 명령을 확인하십시오.");
            };
        } else {
            if (!"setup".equals(args[0])) throw new IllegalArgumentException("명령을 확인하십시오.");
            command = Command.valueOf(args[1].toUpperCase(Locale.ROOT));
            if (command.journal()) throw new IllegalArgumentException("저널 명령을 확인하십시오.");
        }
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
        if (command == Command.JOURNAL_GAP) {
            var boot = java.util.UUID.fromString(values.get(BOOT));
            long first = Long.parseLong(values.get(FIRST));
            long last = Long.parseLong(values.get(LAST));
            if (!boot.toString().equalsIgnoreCase(values.get(BOOT)) || first < 1 || last < first
                    || !Set.of("CORRUPTED", "STORAGE_LOST").contains(values.get(LOSS))) {
                throw new IllegalArgumentException("기동 회차와 유실 구간을 확인하십시오.");
            }
        }
        if (values.containsKey(HOST)) {
            values.put(HOST, verifiedHost(values.get(HOST)));
        }
        return new SetupOptions(command, Map.copyOf(values));
    }

    /** 포트와 경로는 서버 설정이 소유한다. 접속 이름에는 DNS 이름 또는 단일 IP 주소만 허용한다. */
    private static String verifiedHost(String value) {
        if (value.startsWith("[") && value.endsWith("]")) {
            value = value.substring(1, value.length() - 1);
            if (!value.contains(":")) throw new IllegalArgumentException(HOST);
        }
        if (value.contains(":")) {
            // 이름 조회나 외부 접속 없이 IPv6 리터럴만 해석한다.
            if (!value.matches("[0-9a-fA-F:.]+")) throw new IllegalArgumentException(HOST);
            java.net.Inet6Address.ofLiteral(value);
        } else if (value.length() > 253 || !value.matches("[A-Za-z0-9.-]+")
                || java.net.URI.create("https://" + value).getHost() == null) {
            throw new IllegalArgumentException(HOST);
        }
        return value;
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
        JOURNAL_GAP(true, Set.of(INSTANCE, REASON, OPERATOR, BOOT, FIRST, LAST, LOSS),
                Set.of(INSTANCE, REASON, OPERATOR, BOOT, FIRST, LAST, LOSS)),
        JOURNAL_RECOVER(true, Set.of(PATH, INSTANCE, REASON, OPERATOR), Set.of(PATH, INSTANCE, REASON, OPERATOR)),
        JOURNAL_IMPORT(true, Set.of(PATH, INSTANCE, REASON, OPERATOR), Set.of(PATH, INSTANCE, REASON, OPERATOR)),
        JOURNAL_REPLAY(true, Set.of(PATH, INSTANCE, REASON, OPERATOR), Set.of(PATH, INSTANCE, REASON, OPERATOR)),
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

        boolean journal() {
            return this == JOURNAL_GAP || this == JOURNAL_RECOVER || this == JOURNAL_REPLAY || this == JOURNAL_IMPORT;
        }

        String code() {
            if (this == JOURNAL_GAP) return "journal-confirm-gap";
            if (this == JOURNAL_RECOVER) return "journal-recover";
            if (this == JOURNAL_IMPORT) return "journal-import";
            if (this == JOURNAL_REPLAY) return "journal-replay-held";
            return name().toLowerCase(Locale.ROOT);
        }

        private boolean accepts(String key) {
            return optional.contains(key) || write && (TARGET.equals(key) || APPROVE.equals(key));
        }
    }
}
