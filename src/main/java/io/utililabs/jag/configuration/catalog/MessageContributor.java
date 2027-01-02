package io.utililabs.jag.configuration.catalog;

import org.jspecify.annotations.NonNull;
import java.util.List;
import java.util.stream.Collectors;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.MessageBook;
import io.utililabs.jag.configuration.SnapshotContributor;
import io.utililabs.jag.configuration.SnapshotDraft;

/** 공통 메시지를 바로 찾는 형태로 만들고, 값을 넣을 수 없는 문구를 걸러낸다. */
public final class MessageContributor implements SnapshotContributor<MessageBook> {
    @Override
    public Class<@NonNull MessageBook> part() {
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
                .collect(Collectors.toMap(element -> element.code(), item -> item.document().text()));
        for (var usage : draft.usages(ConfigurationKind.COMMON_MESSAGE)) {
            if (!texts.containsKey(usage.link().code())) {
                draft.reject(usage.user(), "사용하지 않는 공통 메시지를 쓰고 있습니다: " + usage.link().code());
            }
        }
        return new MessageBook(texts);
    }

    /** 운영 오류 메시지와 같은 평문·변수 규칙을 사용한다. */
    static String problem(String text,List<String> variables) {
        return MessageBook.problem(text,variables);
    }
}
