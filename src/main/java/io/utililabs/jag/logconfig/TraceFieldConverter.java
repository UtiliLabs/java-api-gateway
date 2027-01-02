package io.utililabs.jag.logconfig;

import ch.qos.logback.classic.pattern.ClassicConverter;
import ch.qos.logback.classic.spi.ILoggingEvent;
import io.utililabs.jag.configuration.LocalNode;
import java.util.Map;

/** Logback에 전달된 시점의 문맥을 읽는다. 출력 스레드의 MDC나 외부 입력을 내부 채번 근거로 쓰지 않는다. */
public final class TraceFieldConverter extends ClassicConverter {
    /** WAR별 LoggerContext에서만 노드를 공유한다. */
    public static final String NODE = TraceFieldConverter.class.getName() + ".node";

    /** 거래와 거래 없는 사건을 분리해 기록한다. 미등록 상태에서도 오류 로그 자체는 유지한다. */
    @Override
    public String convert(ILoggingEvent event) {
        Map<String, String> fields = event.getMDCPropertyMap();
        var result = new StringBuilder(128);
        if (fields.containsKey("TX")) {
            append(result, "TX", fields.get("TX"));
            append(result, "INST", fields.get("INST"));
            append(result, "EXT", fields.get("EXT"));
            append(result, "EXEC", fields.get("EXEC"));
            append(result, "PARENT", fields.get("PARENT"));
            append(result, "ORIGIN", fields.get("ORIGIN"));
            append(result, "REC", fields.get("REC"));
            append(result, "FILE", fields.get("FILE"));
        } else if (getContext().getObject(NODE) instanceof LocalNode node && node.joined()) {
            append(result, "INST", node.identity().name());
            String id = node.transactions().reservedEvent();
            if (id == null) result.append(" ID_STATE=RESERVATION_EXHAUSTED");
            else append(result, "EVT", id);
        } else {
            result.append("ID_STATE=UNREGISTERED");
        }
        append(result, "traceId", fields.get("traceId"));
        return result.toString();
    }

    /** 외부 식별자의 공백·개행·등호가 다른 로그 필드나 새 줄로 해석되지 않게 이스케이프한다. */
    private static void append(StringBuilder out, String key, String value) {
        if (value == null || value.isEmpty()) return;
        if (!out.isEmpty()) out.append(' ');
        out.append(key).append('=');
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (ch == '=' || ch == '\\' || Character.isISOControl(ch)
                    || Character.isWhitespace(ch) || Character.isSpaceChar(ch)) {
                out.append("\\u").append(java.util.HexFormat.of().toHexDigits(ch));
            } else {
                out.append(ch);
            }
        }
    }
}
