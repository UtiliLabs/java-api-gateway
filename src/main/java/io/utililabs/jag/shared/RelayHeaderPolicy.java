package io.utililabs.jag.shared;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** 전송 경계에서 제외하는 이름과 업무 규칙에서 변경을 금지하는 이름을 한 곳에서 관리한다. */
public final class RelayHeaderPolicy {
    private static final Set<String> LOCAL = Set.of("host", "content-length", "transfer-encoding", "connection",
            "proxy-connection", "keep-alive", "te", "trailer", "upgrade", "expect", "proxy-authenticate",
            "proxy-authorization", "authorization", "cookie", "set-cookie", "forwarded", "x-real-ip",
            "x-api-key", "traceparent", "tracestate", "baggage");

    private static final Set<String> REPRESENTATION=Set.of("content-type","content-encoding","content-range",
            "content-md5","digest","signature","signature-input","x-auth-token","password","access_token",
            "refresh_token","private_key");
    private static final Pattern NAME=Pattern.compile("[A-Za-z0-9_-]{1,128}");

    private RelayHeaderPolicy() {}

    /** Connection 헤더가 지정한 구간 전용 이름은 값 설정이나 이름 변경 전에도 제외한다. */
    public static Set<String> excluded(java.util.List<String> connection) {
        if (connection==null || connection.isEmpty()) return Set.of();
        var names=new java.util.HashSet<String>();
        for (var line:connection) for (var name:line.split(",")) names.add(name.strip().toLowerCase(Locale.ROOT));
        return names;
    }

    /** 실제 송수신 구간의 자격·라우팅·연결 정보다. */
    public static boolean local(String name) {
        String key=name.toLowerCase(Locale.ROOT);
        return LOCAL.contains(key) || key.startsWith("x-forwarded-") || key.startsWith("x-jag-");
    }

    /** 이름 변경의 원래 이름과 새 이름, 직접 입력과 파일 모두에 적용한다. */
    public static void requireWritable(String name) {
        if (name==null || !NAME.matcher(name).matches() || local(name)
                || REPRESENTATION.contains(name.toLowerCase(Locale.ROOT)))
            throw new IllegalArgumentException("업무용 Header 이름을 확인하세요. 보호 대상은 바꿀 수 없습니다.");
    }
}
