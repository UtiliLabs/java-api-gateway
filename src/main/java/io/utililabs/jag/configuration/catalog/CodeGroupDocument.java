package io.utililabs.jag.configuration.catalog;

import java.util.List;
import io.utililabs.jag.configuration.ConfigurationDocument;

/**
 * 공통 코드 그룹 하나의 내용이다. 코드 목록의 순서가 화면의 표시 순서다.
 *
 * @param name 그룹 이름
 * @param locked 프로그램의 상태 값과 1:1이라 코드를 더하거나 중지할 수 없는 그룹인지
 */
public record CodeGroupDocument(String name, boolean locked, List<Entry> codes) implements ConfigurationDocument {
    /** 목록은 저장 뒤에 바뀌지 않게 복사한다. */
    public CodeGroupDocument {
        codes = List.copyOf(codes);
    }

    /** 그룹 자체는 중지하지 않는다. 코드마다 사용 여부를 정한다. */
    @Override
    public boolean enabled() {
        return true;
    }

    /** 정책·Client 작성자는 해당 업무에 공개된 활성 코드만 선택한다. 코드 그룹 자체의 관리 권한을 부여하지 않는다. */
    @Override public boolean selectable(io.utililabs.jag.configuration.ConfigurationKind source,
                                        io.utililabs.jag.configuration.ConfigurationLink link) {
        boolean exposed=switch (source) {
            case ACCESS_POLICY -> "AUDIENCE".equals(link.code());
            case CLIENT -> java.util.Set.of("SYSTEM_CODE","CHANNEL","AUDIENCE").contains(link.code());
            default -> false;
        };
        return exposed && link.code().equals(link.relation()) && link.detail()!=null
                && codes.stream().anyMatch(entry->entry.enabled() && entry.code().equals(link.detail()));
    }

    /** 코드 하나다. 코드 값은 한번 등록하면 바꾸거나 지우지 않는다. 과거 기록이 그 값을 가리키기 때문이다. */
    public record Entry(String code, String name, String description, boolean enabled) {}
}
