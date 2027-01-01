package io.utililabs.jag.configuration.catalog;

import java.util.List;
import io.utililabs.jag.configuration.ConfigurationDocument;

/**
 * 공통 메시지 하나의 내용이다.
 *
 * @param name 화면에 보이는 이름
 * @param text 평문 문구
 * @param enabled 사용 여부. 프로그램이 쓰는 메시지는 항상 사용한다
 * @param locked 프로그램이 쓰는 메시지인지. 이름과 문구만 바꿀 수 있다
 * @param variables 프로그램이 값을 넣어 주는 자리 이름. 문구는 이 자리만 쓸 수 있고 모두 써야 한다
 */
public record MessageDocument(String name, String text, boolean enabled, boolean locked, List<String> variables)
        implements ConfigurationDocument {
    /** 목록은 저장 뒤에 바뀌지 않게 복사한다. */
    public MessageDocument {
        variables = List.copyOf(variables);
    }
}
