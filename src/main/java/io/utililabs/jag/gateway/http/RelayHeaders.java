package io.utililabs.jag.gateway.http;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.http.HttpHeaders;

/** 전송 구간에 속한 헤더와 자격증명을 분리한다. 나머지 다중 값은 합치거나 재인코딩하지 않는다. */
final class RelayHeaders {
    private static final Set<String> LOCAL = Set.of("host", "content-length", "transfer-encoding", "connection",
            "proxy-connection", "keep-alive", "te", "trailer", "upgrade", "expect", "proxy-authenticate",
            "proxy-authorization", "authorization", "cookie", "set-cookie", "forwarded", "x-real-ip",
            "x-api-key", "traceparent", "tracestate", "baggage");

    private RelayHeaders() {}

    static long size(HttpHeaders headers) {
        long bytes = 2;
        for (var field : headers.headerSet()) {
            for (var value : field.getValue()) bytes += field.getKey().length() + (long) value.length() + 4;
        }
        return bytes;
    }

    static Map<String, List<String>> copy(HttpHeaders source, List<String> connection) {
        var excluded = new HashSet<>(LOCAL);
        if (connection != null) {
            for (String line : connection) {
                for (String name : line.split(",")) excluded.add(name.strip().toLowerCase(Locale.ROOT));
            }
        }
        var result = new TreeMap<String, List<String>>(String.CASE_INSENSITIVE_ORDER);
        for (var header : source.headerSet()) {
            var key = header.getKey().toLowerCase(Locale.ROOT);
            if (excluded.contains(key) || key.startsWith("x-forwarded-") || key.startsWith("x-jag-")) continue;
            for (String value : header.getValue()) {
                if (value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0) throw new IllegalArgumentException("잘못된 헤더");
            }
            result.put(header.getKey(), List.copyOf(header.getValue()));
        }
        return result;
    }
}
