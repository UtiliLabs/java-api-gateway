package io.utililabs.jag.shared;

import java.util.regex.Pattern;

/** 도입사 발급 규격을 상태 보고 때 한 번 해석한다. 임의 표현식이나 시스템 시계 접근을 허용하지 않는다. */
public final class GidFormat {
    private static final Pattern TOKEN = Pattern.compile("[A-Z0-9._-]+|\\{(yyyyMMddHHmmssSSS|yyMMddHHmmssSSS|CODE|SEQ:[2-9])}");
    private final String[] parts;
    private final int width;
    private final int stride;
    private final long revision;

    /** 세 토큰을 각각 한 번 사용한다. 잘못된 규격은 거래를 받기 전에 거절한다. */
    public GidFormat(String code, String format, long revision) {
        if (code == null || !code.matches("[A-Z0-9]{1,32}") || format == null || format.length() > 256 || revision < 1)
            throw invalid();
        var tokens = TOKEN.matcher(format);
        var pieces = new java.util.ArrayList<String>();
        int end = 0, size = 0, times = 0, codes = 0, digits = 0;
        while (tokens.find()) {
            if (tokens.start() != end) throw invalid();
            end = tokens.end();
            String tag = tokens.group(1);
            if (tag == null) {
                pieces.add(tokens.group());
                size += tokens.group().length();
            } else if ("CODE".equals(tag)) {
                pieces.add(code);
                codes++;
                size += code.length();
            } else if (tag.startsWith("SEQ:")) {
                if (digits != 0) throw invalid();
                digits = tag.charAt(4) - '0';
                pieces.add("{SEQ}");
                size += digits;
            } else {
                times++;
                pieces.add(tokens.group());
                size += tag.length();
            }
        }
        if (end != format.length() || times != 1 || codes != 1 || digits == 0 || size > 100) throw invalid();
        this.parts = pieces.toArray(String[]::new);
        this.width = digits;
        this.stride = switch (digits) { case 2 -> 1000; case 3 -> 100; case 4 -> 10; default -> 1; };
        this.revision = revision;
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("GID 발급 코드와 시각·코드·순번 형식을 확인하세요.");
    }

    /** 인스턴스가 실제 사용 중인 버전을 다음 상태 보고에 포함한다. */
    public long revision() { return revision; }

    // 짧은 순번에서도 기동 세대 10개를 구분한다. 일반 거래 ID와 사건 ID가 소비한 구간도 다시 쓰지 않는다.
    long align(long candidate) {
        return ((candidate + stride - 1) / stride) * stride;
    }

    String render(String id, long value, char generation) {
        int capacity = 10_000 / stride;
        int number = ((generation - '0') * capacity + (int)(value % 10_000) / stride + 1) % (10 * capacity);
        String digits = Integer.toString(number);
        var output = new StringBuilder(32);
        for (var part : parts) {
            switch (part) {
                case "{yyyyMMddHHmmssSSS}" -> output.append(id, 0, 17);
                case "{yyMMddHHmmssSSS}" -> output.append(id, 2, 17);
                case "{SEQ}" -> output.append("000000000", 0, width - digits.length()).append(digits);
                default -> output.append(part);
            }
        }
        return output.toString();
    }
}
