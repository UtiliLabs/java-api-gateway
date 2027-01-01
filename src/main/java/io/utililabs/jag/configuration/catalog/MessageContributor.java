package io.utililabs.jag.configuration.catalog;

import java.util.List;
import java.util.Set;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.MessageBook;
import io.utililabs.jag.configuration.SnapshotContributor;
import io.utililabs.jag.configuration.SnapshotDraft;

/** 공통 메시지를 바로 찾는 형태로 만들고, 값을 넣을 수 없는 문구를 걸러낸다. */
public final class MessageContributor implements SnapshotContributor<MessageBook> {
    private static final Pattern VARIABLE = Pattern.compile("\\{([A-Za-z][A-Za-z0-9_]*)}");
    private static final Pattern UNSAFE = Pattern.compile("[<>\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]");

    @Override
    public Class<MessageBook> part() {
        return MessageBook.class;
    }

    @Override
    public MessageBook contribute(SnapshotDraft draft) {
        var items = draft.all(CatalogContributor.MESSAGES);
        for (var item : items) {
            String problem = problem(item.document().text(), item.document().variables());
            if (problem != null) {
                draft.reject(item, problem);
            } else if (item.document().locked() && !item.document().enabled()) {
                draft.reject(item, "프로그램이 쓰는 메시지는 사용 중지할 수 없습니다.");
            }
        }
        var texts = items.stream().filter(item -> item.document().enabled())
                .collect(Collectors.toMap(ConfigurationItem::code, item -> item.document().text()));
        for (var usage : draft.usages(ConfigurationKind.COMMON_MESSAGE)) {
            if (!texts.containsKey(usage.link().code())) {
                draft.reject(usage.user(), "사용하지 않는 공통 메시지를 쓰고 있습니다: " + usage.link().code());
            }
        }
        return new MessageBook(texts);
    }

    /** 문구를 쓸 수 없는 이유다. 쓸 수 있으면 null이다. 화면의 입력 검증과 같은 규칙이다. */
    static String problem(String text, List<String> variables) {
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
