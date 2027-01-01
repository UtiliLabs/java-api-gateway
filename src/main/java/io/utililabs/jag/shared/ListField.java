package io.utililabs.jag.shared;

/**
 * 목록에서 검색하거나 정렬할 수 있는 항목 하나다. 여기에 없는 항목은 요청에 넣어도 거절된다.
 *
 * @param key 요청에 쓰는 항목 이름. 응답 행의 칸 이름과 같다
 * @param kind 값을 읽고 비교하는 방식
 * @param sql 비교와 정렬에 쓰는 고정 SQL 식. 사용자 입력을 넣지 않는다
 * @param sortable 정렬에도 쓸 수 있는지
 */
public record ListField(String key, Kind kind, String sql, boolean sortable) {
    /** 이름·설명처럼 일부만 입력해도 찾는 항목. 건수가 적은 설정 목록에만 쓴다. */
    public static ListField text(String key, String sql) {
        return new ListField(key, Kind.CONTAINS, sql, true);
    }

    /** 대용량 이력의 ID처럼 앞부분만 대조해 색인을 쓰는 항목. */
    public static ListField prefix(String key, String sql) {
        return new ListField(key, Kind.PREFIX, sql, true);
    }

    /** 전체가 일치해야 하는 문자열과 코드. */
    public static ListField exact(String key, String sql) {
        return new ListField(key, Kind.EXACT, sql, true);
    }

    /** 전체가 일치해야 하는 내부 식별자. */
    public static ListField id(String key, String sql) {
        return new ListField(key, Kind.ID, sql, true);
    }

    /** 예·아니요 항목. */
    public static ListField flag(String key, String sql) {
        return new ListField(key, Kind.FLAG, sql, true);
    }

    /** 시작과 종료를 각각 생략할 수 있는 일시 범위. 시작은 포함하고 종료는 제외한다. */
    public static ListField time(String key, String sql) {
        return new ListField(key, Kind.TIME, sql, true);
    }

    /** 시작과 종료가 모두 필요하고 24시간을 넘을 수 없는 이력 조회 기간. 비어 있지 않은 열에만 쓴다. */
    public static ListField period(String key, String sql) {
        return new ListField(key, Kind.PERIOD, sql, true);
    }

    /** 양 끝을 포함하는 수치 범위. */
    public static ListField number(String key, String sql) {
        return new ListField(key, Kind.NUMBER, sql, true);
    }

    /** 조회 코드가 직접 처리하는 검색 항목. 보호 색인이나 메모리 목록으로 찾을 때 쓴다. */
    public static ListField external(String key) {
        return new ListField(key, Kind.EXTERNAL, null, false);
    }

    /** 검색 없이 정렬만 허용하는 항목. */
    public static ListField order(String key, String sql) {
        return new ListField(key, Kind.ORDER, sql, true);
    }

    /** 같은 비교를 쓰되 정렬은 막는다. 보호 색인이나 계산 비용이 큰 식에 쓴다. */
    public ListField unsorted() {
        return new ListField(key, kind, sql, false);
    }

    /** 값을 읽고 비교하는 방식이다. */
    public enum Kind {
        /** 포함 검색. */ CONTAINS,
        /** 앞부분 일치. */ PREFIX,
        /** 완전 일치. */ EXACT,
        /** UUID 일치. */ ID,
        /** 참·거짓. */ FLAG,
        /** 일시 범위. */ TIME,
        /** 필수 이력 기간. */ PERIOD,
        /** 수치 범위. */ NUMBER,
        /** 조회 코드가 해석. */ EXTERNAL,
        /** 정렬 전용. */ ORDER
    }
}
