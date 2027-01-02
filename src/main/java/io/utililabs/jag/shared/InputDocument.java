package io.utililabs.jag.shared;

import org.jspecify.annotations.Nullable;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 관리 API·엑셀·설정 이관이 함께 쓰는 입력 판독기다. 읽은 칸만 허용하므로 서버 관리 필드나 모르는 칸이 섞이면 거절한다.
 * 잘못된 칸을 만나도 멈추지 않고 모아 두었다가 {@link #finish()}에서 한 번에 돌려준다. 한 스레드에서 한 번만 쓴다.
 */
public final class InputDocument {
    private static final int MAX_FAILURES = 200;
    private final Map<String, ?> values;
    private final String prefix;
    private final String row;
    private final List<FieldFailure> failures;
    private final Set<String> seen = new HashSet<>();
    private final List<InputDocument> nested = new ArrayList<>();

    private InputDocument(Map<String, ?> values, String prefix, String row, List<FieldFailure> failures) {
        this.values = values;
        this.prefix = prefix;
        this.row = row;
        this.failures = failures;
    }

    /** 단건 요청 본문을 읽는다. 본문이 없으면 빈 문서로 보고 필수 칸에서 거절한다. */
    public static InputDocument of(Map<String, ?> values) {
        return new InputDocument(values == null ? Map.of() : values, "", null, new ArrayList<>());
    }

    /** 여러 행 중 하나를 읽는다. 모든 행의 사유를 모으도록 호출자가 만든 목록을 공유한다. */
    public static InputDocument ofRow(String row, Map<String, ?> values, List<FieldFailure> failures) {
        return new InputDocument(values, "", row, failures);
    }

    /** 칸이 요청에 있었는지 확인한다. 값이 null이어도 있으면 참이다. 미변경과 명시 삭제를 구별할 때 쓴다. */
    public boolean has(String key) {
        seen.add(key);
        return values.containsKey(key);
    }

    private Object take(String key) {
        seen.add(key);
        return values.get(key);
    }

    /** 필수 한 줄 문자열이다. 앞뒤 공백을 지운다. 거절된 경우 빈 문자열을 돌려주어 나머지 칸 검사를 이어간다. */
    public String text(String key, int max) {
        String value = line(key, max, false);
        if (value == null) {
            reject(key, "필수 값을 입력하세요.");
            return "";
        }
        return value;
    }

    /** 선택 한 줄 문자열이다. 비어 있으면 null이다. */
    public String optionalText(String key, int max) {
        return line(key, max, false);
    }

    /** 선택 여러 줄 문자열이다. 줄바꿈과 탭만 허용하고 다른 제어문자는 거절한다. */
    public String optionalNote(String key, int max) {
        return line(key, max, true);
    }

    /** 필수 여러 줄 문자열이다. */
    public String note(String key, int max) {
        String value = line(key, max, true);
        if (value == null) {
            reject(key, "필수 값을 입력하세요.");
            return "";
        }
        return value;
    }

    private String line(String key, int max, boolean multiline) {
        Object raw = take(key);
        if (raw == null) {
            return null;
        }
        if (!(raw instanceof String || raw instanceof Number || raw instanceof Boolean)) {
            reject(key, "문자 값이 필요합니다.");
            return null;
        }
        String value = raw.toString().strip();
        if (value.isEmpty()) {
            return null;
        }
        if (value.codePointCount(0, value.length()) > max) {
            reject(key, max + "자 이하로 입력하세요.");
            return null;
        }
        boolean control = value.chars().anyMatch(c -> Character.isISOControl(c)
                && !(multiline && (c == '\n' || c == '\r' || c == '\t')));
        if (control || !wellFormed(value)) {
            reject(key, "사용할 수 없는 문자가 있습니다.");
            return null;
        }
        return value;
    }

    private static boolean wellFormed(String value) {
        // 짝이 없는 서로게이트는 UTF-8로 저장할 때 다른 글자로 바뀐다.
        return value.codePoints().noneMatch(c -> c >= Character.MIN_SURROGATE && c <= Character.MAX_SURROGATE);
    }

    /** 형식이 정해진 필수 값이다. guide에는 올바른 형식을 사용자 말로 적는다. */
    public String matching(String key, Pattern pattern, int max, String guide) {
        String value = text(key, max);
        if (!value.isEmpty() && !pattern.matcher(value).matches()) {
            reject(key, guide);
            return "";
        }
        return value;
    }

    /** 형식이 정해진 선택 값이다. 비어 있으면 null이다. */
    public String optionalMatching(String key, Pattern pattern, int max, String guide) {
        String value = optionalText(key, max);
        if (value != null && !pattern.matcher(value).matches()) {
            reject(key, guide);
            return null;
        }
        return value;
    }

    /** 허용 목록에서 고르는 필수 값이다. 목록은 공통 코드 그룹이나 서버 상태가 정한다. */
    public String choice(String key, Collection<String> allowed) {
        String value = text(key, 200);
        if (!value.isEmpty() && !allowed.contains(value)) {
            reject(key, "허용하지 않는 값입니다.");
            return "";
        }
        return value;
    }

    /** 허용 목록에서 고르는 선택 값이다. 비어 있으면 null이다. */
    public String optionalChoice(String key, Collection<String> allowed) {
        String value = optionalText(key, 200);
        if (value != null && !allowed.contains(value)) {
            reject(key, "허용하지 않는 값입니다.");
            return null;
        }
        return value;
    }

    /** 제품이 뜻을 정한 필수 선택 값이다. 거절된 경우 첫 상수를 돌려준다. 결과는 finish 이후에만 사용한다. */
    public <E extends Enum<E>> E option(String key, Class<E> type) {
        @Nullable E value = optionalOption(key, type);
        if (value == null) {
            if (java.util.Objects.toString(values.get(key), "").isBlank()) {
                reject(key, "필수 값을 선택하세요.");
            }
            return type.getEnumConstants()[0];
        }
        return value;
    }

    /** 제품이 뜻을 정한 선택 값이다. 비어 있거나 거절되면 null이다. */
    public <E extends Enum<E>> @Nullable E optionalOption(String key, Class<E> type) {
        String value = optionalText(key, 200);
        if (value == null) {
            return null;
        }
        for (E candidate : type.getEnumConstants()) {
            if (candidate != null && candidate.name().equals(value)) {
                return candidate;
            }
        }
        reject(key, "허용하지 않는 값입니다.");
        return null;
    }

    /** 범위가 정해진 필수 정수다. 거절된 경우 min을 돌려준다. */
    public long number(String key, long min, long max) {
        Long value = optionalNumber(key, min, max);
        if (value == null) {
            if (java.util.Objects.toString(values.get(key), "").isBlank()) {
                reject(key, "필수 값을 입력하세요.");
            }
            return min;
        }
        return value;
    }

    /** 범위가 정해진 선택 정수다. 양식과 엑셀 칸은 숫자를 글자로 보내므로 정수 표기도 받는다. */
    public Long optionalNumber(String key, long min, long max) {
        Object raw = take(key);
        if (raw == null || raw instanceof String text && text.isBlank()) {
            return null;
        }
        Long value = integer(raw);
        if (value == null || value < min || value > max) {
            reject(key, min + "~" + max + " 사이의 정수를 입력하세요.");
            return null;
        }
        return value;
    }

    private static Long integer(Object raw) {
        try {
            return switch (raw) {
                case Integer i -> i.longValue();
                case Long l -> l;
                case BigInteger b -> b.longValueExact();
                case BigDecimal d -> d.longValueExact();
                case Double d -> BigDecimal.valueOf(d).longValueExact();
                case String s when s.strip().matches("-?[0-9]{1,18}") -> Long.valueOf(s.strip());
                default -> null;
            };
        } catch (ArithmeticException | NumberFormatException notInteger) {
            return null;
        }
    }

    /** 필수 예·아니요 값이다. */
    public boolean flag(String key) {
        Boolean value = bool(key);
        if (value == null) {
            reject(key, "필수 값을 선택하세요.");
            return false;
        }
        return value;
    }

    /** 생략하면 기본값을 쓰는 예·아니요 값이다. */
    public boolean flag(String key, boolean fallback) {
        Boolean value = bool(key);
        return value == null ? fallback : value;
    }

    private Boolean bool(String key) {
        Object raw = take(key);
        return switch (raw) {
            case Boolean b -> b;
            case String s when s.equals("true") || s.equals("Y") -> Boolean.TRUE;
            case String s when s.equals("false") || s.equals("N") -> Boolean.FALSE;
            case null -> null;
            default -> {
                reject(key, "예 또는 아니요 값이 필요합니다.");
                yield null;
            }
        };
    }

    /** 시간대가 포함된 선택 시각이다. 시간대가 없으면 서버 시간대로 추측하지 않고 거절한다. */
    public OffsetDateTime optionalInstant(String key) {
        String value = optionalText(key, 40);
        if (value == null) {
            return null;
        }
        try {
            return OffsetDateTime.parse(value);
        } catch (DateTimeParseException invalid) {
            reject(key, "시간대가 포함된 일시가 필요합니다.");
            return null;
        }
    }

    /** 선택 날짜다. 형식은 yyyy-MM-dd만 받는다. */
    public LocalDate optionalDate(String key) {
        String value = optionalText(key, 10);
        if (value == null) {
            return null;
        }
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException invalid) {
            reject(key, "날짜는 yyyy-MM-dd 형식으로 입력하세요.");
            return null;
        }
    }

    /** 문자열 목록이다. 순서를 유지하고 중복은 거절한다. 생략하면 빈 목록이다. */
    public List<String> texts(String key, int maxItems, int maxLength) {
        Object raw = take(key);
        if (raw == null) {
            return List.of();
        }
        if (!(raw instanceof List<?> items) || items.size() > maxItems) {
            reject(key, maxItems + "개 이하의 목록이 필요합니다.");
            return List.of();
        }
        var result = new ArrayList<String>(items.size());
        for (Object item : items) {
            if (!(item instanceof String text) || text.isBlank() || text.length() > maxLength
                    || text.chars().anyMatch(Character::isISOControl) || result.contains(text)) {
                reject(key, "비어 있거나 중복된 항목을 확인하세요.");
                return List.of();
            }
            result.add(text);
        }
        return List.copyOf(result);
    }

    /** 선택 하위 문서다. 없으면 null이다. 하위 칸의 사유는 {@code 칸.하위칸} 경로로 모인다. */
    public InputDocument optionalChild(String key) {
        Object raw = take(key);
        if (raw == null) {
            return null;
        }
        if (raw instanceof Map<?, ?> map) {
            return child(key, map);
        }
        reject(key, "묶음 값이 필요합니다.");
        return null;
    }

    /** 반복 하위 문서다. 생략하면 빈 목록으로 보고 최소 개수를 검사한다. */
    public List<InputDocument> children(String key, int min, int max) {
        Object raw = take(key);
        var items = raw == null ? List.of() : raw instanceof List<?> list ? list : null;
        if (items == null || items.size() < min || items.size() > max) {
            reject(key, min + "~" + max + "개를 등록할 수 있습니다.");
            return List.of();
        }
        var result = new ArrayList<InputDocument>(items.size());
        for (int i = 0; i < items.size(); i++) {
            if (items.get(i) instanceof Map<?, ?> map) {
                result.add(child(key + "[" + i + "]", map));
            } else {
                reject(key + "[" + i + "]", "묶음 값이 필요합니다.");
            }
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private InputDocument child(String key, Map<?, ?> map) {
        // 모든 본문은 JSON 객체에서 만들어져 키가 문자열이다.
        var child = new InputDocument((Map<String, ?>) map, prefix + key + ".", row, failures);
        nested.add(child);
        return child;
    }

    /** 업무 규칙에 어긋난 칸을 추가한다. 이미 거절된 칸에는 첫 사유만 남긴다. */
    public void reject(String key, String message) {
        String path = prefix + key;
        boolean known = failures.stream().anyMatch(f -> f.path().equals(path) && java.util.Objects.equals(f.row(), row));
        if (!known && failures.size() < MAX_FAILURES) {
            failures.add(new FieldFailure(path, row, message));
        }
    }

    /** 지금까지 거절된 칸이 없는지 확인한다. 참조 조회처럼 비용이 드는 검사를 건너뛸 때 쓴다. */
    public boolean valid() {
        return failures.isEmpty();
    }

    /** 읽지 않은 칸을 거절 사유에 추가한다. 여러 행을 모으는 경우 호출자가 마지막에 한 번 던진다. */
    public void close() {
        for (String key : values.keySet()) {
            if (!seen.contains(key)) {
                reject(key, "허용하지 않는 항목입니다.");
            }
        }
        nested.forEach(element -> element.close());
    }

    /** 모든 칸을 읽은 뒤 호출한다. 하나라도 거절되면 저장 전에 전부 취소한다. */
    public void finish() {
        close();
        if (!failures.isEmpty()) {
            throw SafeFailure.invalid(failures);
        }
    }
}
