package io.utililabs.jag.shared;

import java.util.List;
import java.util.function.Function;

/**
 * 한 페이지의 조회 결과다.
 *
 * @param items 현재 페이지의 행
 * @param total 조건에 맞는 전체 건수
 * @param page 1부터 시작하는 페이지 번호
 * @param size 요청한 페이지당 건수
 */
public record PageResult<T>(List<T> items, long total, int page, int size) {
    /** 바꿀 수 없는 결과로 고정한다. */
    public PageResult {
        items = List.copyOf(items);
    }

    /** 같은 페이지 정보를 유지하며 행의 표현만 바꾼다. */
    public <R> PageResult<R> map(Function<T, R> mapper) {
        return new PageResult<>(items.stream().map(mapper).toList(), total, page, size);
    }
}
