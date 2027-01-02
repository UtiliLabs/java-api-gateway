package io.utililabs.jag.configuration;

import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.regex.MatchResult;
import java.util.stream.Collectors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 지금 적용된 공통 메시지다. 스냅샷에서 {@code part(MessageBook.class)}로 가져온다. 불변이다.
 * 문구는 평문이며 {@code {이름}} 자리만 값으로 바꾼다. 식이나 HTML을 해석하지 않는다.
 */
public record MessageBook(Map<String, String> texts) {
    private static final Pattern VARIABLE = Pattern.compile("\\{([A-Za-z][A-Za-z0-9_]*)}");
    private static final Pattern UNSAFE = Pattern.compile("[<>\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]");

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

    /** 문구를 쓸 수 없는 이유다. 쓸 수 있으면 null이다. 화면의 입력 검증과 같은 규칙이다. */
    public static String problem(String text, List<String> variables) {
        if (text.isBlank() || text.length() > 1000) {
            return "문구는 1~1000자로 입력하세요.";
        }
        if (UNSAFE.matcher(text).find()) {
            return "문구에 <, >, 제어 문자를 쓸 수 없습니다.";
        }
        if (VARIABLE.matcher(text).replaceAll("").matches("(?s).*[{}].*")) {
            return "중괄호는 {이름} 형식으로만 쓸 수 있습니다.";
        }
        var used = VARIABLE.matcher(text).results().map((MatchResult found) -> found.group(1)).collect(Collectors.toSet());
        return used.equals(Set.copyOf(variables)) ? null
                : variables.isEmpty() ? "이 메시지에는 바꿔 넣을 값이 없습니다."
                : "다음 자리를 모두 한 번 이상 쓰세요: " + variables.stream().map(name -> "{" + name + "}").collect(Collectors.joining(", "));
    }
}
