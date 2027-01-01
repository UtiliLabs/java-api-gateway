package io.utililabs.jag.configuration;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 지금 적용된 공통 메시지다. 스냅샷에서 {@code part(MessageBook.class)}로 가져온다. 불변이다.
 * 문구는 평문이며 {@code {이름}} 자리만 값으로 바꾼다. 식이나 HTML을 해석하지 않는다.
 */
public record MessageBook(Map<String, String> texts) {
    private static final Pattern VARIABLE = Pattern.compile("\\{([A-Za-z][A-Za-z0-9_]*)}");

    /** 메시지 ID마다 문구 하나다. */
    public MessageBook {
        texts = Map.copyOf(texts);
    }

    /** 문구를 찾아 자리를 채운다. 없는 메시지면 ID를, 값이 없는 자리면 —를 보인다. 안내 문구 때문에 업무 처리가 실패하지 않게 한다. */
    public String text(String id, Map<String, String> values) {
        String text = texts.get(id);
        return text == null ? id : VARIABLE.matcher(text)
                .replaceAll(found -> Matcher.quoteReplacement(values.getOrDefault(found.group(1), "—")));
    }

    /** 바꿀 자리가 없는 문구를 찾는다. */
    public String text(String id) {
        return text(id, Map.of());
    }
}
