package io.utililabs.jag.shared;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 목록 하나의 검색·정렬 허용 범위다. 조회 클래스가 상수로 선언하고 {@link #read}로 요청을 해석한다.
 * 모든 목록이 같은 요청 형식(page·size·sort·항목·항목.from·항목.to)을 쓴다.
 */
public final class ListSchema {
    private final Map<String, ListField> fields;
    private final String sort;
    private final boolean descending;
    private final String tie;

    /**
     * 정렬 항목이 없을 때의 기본 순서와 허용 항목을 정한다.
     *
     * @param sort 기본 정렬 항목. 앞에 -를 붙이면 내림차순이다
     * @param tie 같은 값의 순서를 고정하는 유일한 열
     */
    public ListSchema(String sort, String tie, ListField... fields) {
        var map = new LinkedHashMap<String, ListField>();
        for (ListField field : fields) {
            if (map.put(field.key(), field) != null) {
                throw new IllegalArgumentException("중복 검색 항목 " + field.key());
            }
        }
        this.fields = Map.copyOf(map);
        this.descending = sort.startsWith("-");
        this.sort = descending ? sort.substring(1) : sort;
        this.tie = tie;
        if (!this.fields.containsKey(this.sort) || !this.fields.get(this.sort).sortable()) {
            throw new IllegalArgumentException("기본 정렬 항목 누락 " + sort);
        }
    }

    /** 요청 값을 읽어 조회 조건을 만든다. 모르는 항목·반복된 항목·상한을 넘는 값은 칸 이름과 함께 거절한다. */
    public ListQuery read(Map<String, List<String>> request) {
        return new ListQuery(this, request);
    }

    ListField field(String key) {
        return fields.get(key);
    }

    Iterable<ListField> fields() {
        return fields.values();
    }

    String sort() {
        return sort;
    }

    boolean descending() {
        return descending;
    }

    String tie() {
        return tie;
    }
}
