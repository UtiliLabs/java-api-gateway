package io.utililabs.jag.shared;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 검증이 끝난 목록 요청이다. 값은 모두 바인딩하고 SQL에는 {@link ListSchema}에 선언한 고정 식만 넣는다.
 * 권한·환경 범위는 조회 코드가 {@link #and}로 더한다. 한 요청에서만 사용하며 스레드 사이에 공유하지 않는다.
 */
public final class ListQuery {
    private static final ScopedValue<Integer> DEFAULT_SIZE = ScopedValue.newInstance();

    /** 관리 요청 한 건의 활성 목록 기본값을 조회 중에만 사용한다. 예외·취소 뒤에는 자동으로 해제된다. */
    public static <T> T withPageSize(int size, java.util.function.Supplier<T> action) {
        if (size<1 || size>MAX_SIZE) throw new IllegalArgumentException("기본 건수가 허용 범위를 벗어났습니다.");
        return ScopedValue.where(DEFAULT_SIZE,size).call(action::get);
    }

    /** 목록과 이력이 공유하는 페이지당 최대 건수다. */
    public static final int MAX_SIZE = 100;
    /** 이력 한 번에 조회할 수 있는 최대 기간이다. */
    public static final Duration MAX_PERIOD = Duration.ofHours(24);
    private static final int MAX_TEXT = 100;
    private static final int MAX_OFFSET = 1_000_000;
    private final StringBuilder where = new StringBuilder(" WHERE TRUE");
    private final @NonNull Map<String, Object> parameters = new HashMap<>();
    private final Map<String, String> external = new HashMap<>();
    private final List<FieldFailure> failures = new ArrayList<>();
    private final int page;
    private final int size;
    private final String order;

    ListQuery(ListSchema schema, Map<String, List<String>> request) {
        var values = single(schema, request);
        page = integer(values.remove("page"), "page", 1, Integer.MAX_VALUE, 1);
        // 관리 요청 밖의 내부 조회는 설정을 읽을 수 없으므로 누락된 건수에 최소 범위만 허용한다.
        size = integer(values.remove("size"), "size", 1, MAX_SIZE, DEFAULT_SIZE.orElse(1));
        if ((long) (page - 1) * size > MAX_OFFSET) {
            failures.add(new FieldFailure("page", null, "검색 조건을 좁혀 다시 조회하세요."));
        }
        order = order(schema, values.remove("sort"));
        for (ListField field : schema.fields()) {
            apply(field, values);
        }
        if (!failures.isEmpty()) {
            throw SafeFailure.invalid(failures);
        }
    }

    private Map<String, String> single(ListSchema schema, Map<String, List<String>> request) {
        var values = new HashMap<String, String>();
        request.forEach((name, list) -> {
            String key = name.endsWith(".from") || name.endsWith(".to") ? name.substring(0, name.lastIndexOf('.')) : name;
            boolean known = name.equals("page") || name.equals("size") || name.equals("sort") || schema.field(key) != null;
            if (!known || list.size() != 1) {
                failures.add(new FieldFailure(name, null, "검색할 수 없는 항목입니다."));
            } else if (list.getFirst() != null && !list.getFirst().isBlank()) {
                values.put(name, list.getFirst().strip());
            }
        });
        return values;
    }

    private int integer(String text, String key, int min, int max, int fallback) {
        if (text == null) {
            return fallback;
        }
        try {
            int value = Integer.parseInt(text);
            if (value >= min && value <= max) {
                return value;
            }
        } catch (NumberFormatException invalid) {
            // 아래의 같은 안내로 모은다.
        }
        failures.add(new FieldFailure(key, null, key.equals("size") ? "페이지당 1~100건까지 조회할 수 있습니다."
                : "페이지 번호를 확인하세요."));
        return fallback;
    }

    private String order(ListSchema schema, String text) {
        boolean descending = text == null ? schema.descending() : text.startsWith("-");
        String key = text == null ? schema.sort() : descending ? text.substring(1) : text;
        ListField field = schema.field(key);
        if (field == null || !field.sortable()) {
            failures.add(new FieldFailure("sort", null, "정렬할 수 없는 항목입니다."));
            return "";
        }
        String direction = descending ? " DESC" : " ASC";
        // 이력 기간 열은 비어 있지 않다. 색인 순서와 달라지지 않도록 빈 값 위치를 지정하지 않는다.
        String nulls = field.kind() == ListField.Kind.PERIOD ? "" : " NULLS LAST";
        return " ORDER BY " + field.sql() + direction + nulls + ", " + schema.tie() + direction;
    }

    private void apply(ListField field, Map<String, String> values) {
        String key = field.key();
        String name = "f_" + key;
        String value = values.get(key);
        boolean range = field.kind() == ListField.Kind.TIME || field.kind() == ListField.Kind.PERIOD
                || field.kind() == ListField.Kind.NUMBER;
        if (range) {
            range(field, name, values.get(key + ".from"), values.get(key + ".to"));
            if (value != null) {
                fail(key, "시작과 종료 값을 나누어 입력하세요.");
            }
            return;
        }
        if (values.containsKey(key + ".from") || values.containsKey(key + ".to")) {
            fail(key, "범위로 검색할 수 없는 항목입니다.");
        }
        if (value == null) {
            return;
        }
        if (value.length() > MAX_TEXT || value.chars().anyMatch(Character::isISOControl)) {
            fail(key, "검색어는 100자 이하로 입력하세요.");
            return;
        }
        switch (field.kind()) {
            case CONTAINS -> and(field.sql() + " ILIKE :" + name, name, "%" + escape(value) + "%");
            case PREFIX -> and(field.sql() + " LIKE :" + name, name, escape(value) + "%");
            case EXACT -> and(field.sql() + " = :" + name, name, value);
            case FLAG -> {
                if (value.equals("true") || value.equals("false")) {
                    and(field.sql() + " = :" + name, name, Boolean.valueOf(value));
                } else {
                    fail(key, "예 또는 아니요로 검색하세요.");
                }
            }
            case ID -> {
                try {
                    and(field.sql() + " = :" + name, name, UUID.fromString(value));
                } catch (IllegalArgumentException invalid) {
                    fail(key, "ID 형식을 확인하세요.");
                }
            }
            case EXTERNAL -> external.put(key, value);
            default -> fail(key, "검색할 수 없는 항목입니다.");
        }
    }

    private void range(ListField field, String name, String from, String to) {
        String key = field.key();
        if (field.kind() == ListField.Kind.PERIOD && (from == null || to == null)) {
            fail(key, "조회 기간을 입력하세요.");
            return;
        }
        if (field.kind() == ListField.Kind.NUMBER) {
            BigDecimal low = decimal(key, from);
            BigDecimal high = decimal(key, to);
            if (low != null && high != null && low.compareTo(high) > 0) {
                fail(key, "최솟값이 최댓값보다 큽니다.");
            }
            bound(field, name, " >= ", low, " <= ", high);
            return;
        }
        OffsetDateTime start = instant(key, from);
        OffsetDateTime end = instant(key, to);
        if (start != null && end != null) {
            if (!start.isBefore(end)) {
                fail(key, "종료 일시는 시작 일시보다 늦어야 합니다.");
            } else if (field.kind() == ListField.Kind.PERIOD && Duration.between(start, end).compareTo(MAX_PERIOD) > 0) {
                fail(key, "조회 기간은 최대 24시간입니다.");
            }
        }
        bound(field, name, " >= ", start, " < ", end);
    }

    private void bound(ListField field, String name, String low, Object from, String high, Object to) {
        if (from != null) {
            and(field.sql() + low + ":" + name + "_from", name + "_from", from);
        }
        if (to != null) {
            and(field.sql() + high + ":" + name + "_to", name + "_to", to);
        }
    }

    private OffsetDateTime instant(String key, String text) {
        try {
            return text == null ? null : OffsetDateTime.parse(text);
        } catch (DateTimeParseException invalid) {
            fail(key, "시간대가 포함된 일시를 입력하세요.");
            return null;
        }
    }

    private BigDecimal decimal(String key, String text) {
        if (text == null) {
            return null;
        }
        if (!text.matches("-?[0-9]{1,15}(\\.[0-9]{1,6})?")) {
            fail(key, "숫자로 입력하세요.");
            return null;
        }
        return new BigDecimal(text);
    }

    private void fail(String key, String message) {
        failures.add(new FieldFailure(key, null, message));
    }

    /** LIKE 와일드카드를 글자로 취급하게 바꾼다. */
    public static String escape(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    /** 조회 코드가 직접 해석할 검색 값이다. 입력하지 않았으면 비어 있다. */
    public Optional<String> value(String key) {
        return Optional.ofNullable(external.get(key));
    }

    /**
     * 관리자 항목을 로그인 ID나 이름의 정확한 일치로 찾는다. SYSTEM은 기록은 있으나 담당 관리자가 없는 행을 찾는다.
     *
     * @param key {@link ListField#external}로 선언한 검색 항목
     * @param column 관리자 내부 식별자가 든 고정 열
     * @param recorded 그 기록의 일시가 든 고정 열. 비어 있으면 아직 아무도 처리하지 않은 행이다
     */
    public ListQuery administrator(String key, String column, String recorded, AdministratorDirectory directory) {
        value(key).ifPresent(text -> {
            if (text.equalsIgnoreCase("SYSTEM")) {
                and(column + " IS NULL AND " + recorded + " IS NOT NULL");
                return;
            }
            var ids = directory.matching(text).stream().map(element -> element.toString()).toArray(String[]::new);
            and(column + " = ANY(CAST(:by_" + key + " AS uuid[]))", "by_" + key, ids);
        });
        return this;
    }

    /** 고정 조건을 더한다. 사용자 입력을 식에 이어 붙이지 않는다. */
    public ListQuery and(String condition) {
        where.append(" AND ").append(condition);
        return this;
    }

    /** 바인딩 값 하나를 쓰는 고정 조건을 더한다. */
    public ListQuery and(String condition, String name, Object value) {
        parameters.put(name, value);
        return and(condition);
    }

    /** SELECT 절과 FROM 절에서 쓰는 추가 값을 바인딩한다. */
    public ListQuery bind(String name, Object value) {
        parameters.put(name, value);
        return this;
    }

    /** 같은 트랜잭션에서 전체 건수와 현재 페이지를 읽는다. columns와 source는 고정 SQL만 받는다. */
    public <T> PageResult<T> page(JdbcClient db, String columns, String source, RowMapper<T> mapper) {
        long total = db.sql("SELECT count(*) FROM " + source + where).params(parameters).query(Long.class).single();
        if (total == 0) {
            return new PageResult<>(List.of(), 0, page, size);
        }
        return new PageResult<>(rows(db, columns, source, mapper, size, (page - 1) * size), total, page, size);
    }

    /** 목록과 엑셀이 같은 SQL과 표시 처리를 공유한다. 파일 상한이 없을 때만 페이지를 적용한다. */
    public <T> PageResult<T> pageOrExport(JdbcClient db, String columns, String source, RowMapper<T> mapper, Integer maximum) {
        if (maximum == null) return page(db,columns,source,mapper);
        var data = all(db,columns,source,mapper,maximum);
        return new PageResult<>(data,data.size(),1,maximum);
    }

    /** 내려받기처럼 페이지 없이 읽는다. 상한보다 한 건 더 읽어 초과 여부를 판정하고 초과하면 거절한다. */
    public <T> List<T> all(JdbcClient db, String columns, String source, RowMapper<T> mapper, int limit) {
        var rows = rows(db, columns, source, mapper, limit + 1, 0);
        if (rows.size() > limit) {
            throw SafeFailure.rejected("API.TOO_MANY", "한 번에 " + limit + "건까지 처리할 수 있습니다. 조건을 좁혀 다시 시도하세요.");
        }
        return rows;
    }

    private <T> List<T> rows(JdbcClient db, String columns, String source, RowMapper<T> mapper, int limit, int offset) {
        return db.sql("SELECT " + columns + " FROM " + source + where + order + " LIMIT :limit_ OFFSET :offset_")
                .params(parameters).param("limit_", limit).param("offset_", offset).query(requireNonNull(mapper)).list();
    }
}
