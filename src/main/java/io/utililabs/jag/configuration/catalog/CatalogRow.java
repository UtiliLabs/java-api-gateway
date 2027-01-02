package io.utililabs.jag.configuration.catalog;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;
import com.fasterxml.jackson.annotation.JsonIgnore;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.ObjectActions;

/**
 * 공통 코드나 공통 메시지 하나다. 두 메뉴가 같은 목록과 상세를 쓰므로 모양도 같다.
 *
 * @param id 식별 코드({@code 그룹.코드})
 * @param text 코드의 설명이나 메시지의 문구
 * @param locked 프로그램이 쓰는 항목이라 사용 여부를 바꿀 수 없는지
 * @param order 그룹 안의 표시 순서(1부터). 메시지는 0이다
 * @param variables 메시지에 반드시 써야 하는 자리 이름. 코드는 비어 있다
 * @param references 운영 중인 설정 가운데 이 항목을 쓰는 수
 * @param operating 아직 적용하지 못한 변경이 보이는 동안 실제로 운영 중인 내용. 모두 적용됐거나 새 항목이면 null이다
 * @param applied 보이는 내용이 지금 운영 중인지
 * @param revision 저장할 때 그대로 돌려보내는 변경 번호. 코드는 그룹의 번호다
 */
public record CatalogRow(String id, String group, String groupName, String name, String text, boolean enabled, boolean locked,
                         int order, List<String> variables, long references, Content operating, boolean applied, long revision,
                         OffsetDateTime createdAt, @JsonIgnore UUID creator, String createdBy, OffsetDateTime updatedAt,
                         @JsonIgnore UUID editor, String updatedBy, @JsonIgnore UUID object,
                         boolean canEdit, boolean canChangeStatus) {
    /** 운영 중인 내용 가운데 바꿀 수 있는 값이다. */
    public record Content(String name, String text, boolean enabled) {}

    private CatalogRow named(Map<UUID, String> names, ObjectActions scope) {
        return new CatalogRow(id, group, groupName, name, text, enabled, locked, order, variables, references, operating, applied,
                revision, createdAt, creator, creator == null ? null : names.get(creator), updatedAt,
                editor, editor == null ? null : names.get(editor), object,
                scope.edit().allows(object), scope.status().allows(object));
    }

    /** 등록자와 수정자의 이름을 한 번에 채운다. */
    static PageResult<CatalogRow> named(PageResult<CatalogRow> page, AdministratorDirectory directory, ObjectActions scope) {
        var names = directory.labels(page.items().stream().flatMap(row -> Stream.of(row.creator, row.editor))
                .filter(Objects::nonNull).collect(java.util.stream.Collectors.<java.util.UUID>toSet()));
        return page.map(row -> row.named(names, scope));
    }
}
