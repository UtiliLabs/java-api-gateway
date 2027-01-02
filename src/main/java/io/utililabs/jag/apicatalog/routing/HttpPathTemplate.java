package io.utililabs.jag.apicatalog.routing;

import static java.util.Objects.requireNonNull;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.server.PathContainer;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

/** 고정 경로와 명시적 한 구간 변수만 승인한다. 정규식이나 와일드카드를 거래 입력으로 실행하지 않는다. */
public final class HttpPathTemplate {
    private static final Pattern VARIABLE = Pattern.compile("[{][A-Za-z_][A-Za-z0-9_]*[}]");
    private final List<String> segments;
    private final int variables;
    private final PathPattern pattern;

    /** 호출 URI를 구성 적용 때 한 번만 파싱한다. 변수 중복 등 부적합한 문법은 적용을 거절한다. */
    public HttpPathTemplate(String path) {
        if (!path.startsWith("/") || path.contains("//") || path.contains("%")) {
            throw new IllegalArgumentException("호출 URI는 인코딩 전의 절대 경로여야 합니다.");
        }
        segments = List.of(path.substring(1).split("/", -1));
        int count = 0;
        for (String segment : segments) {
            if (VARIABLE.matcher(segment).matches()) {
                count++;
            } else if (segment.equals(".") || segment.equals("..") || segment.chars().anyMatch(c ->
                    Character.isISOControl(c) || Character.isWhitespace(c) || "{}*?;#\\".indexOf(c) >= 0)) {
                throw new IllegalArgumentException("호출 URI의 고정 경로나 변수 형식을 확인하세요.");
            }
        }
        variables = count;
        pattern = PathPatternParser.defaultInstance.parse(path);
    }

    /** 송신 경로가 수신 경로에 없는 값을 요구하지 않는지 적용 전에 판정한다. */
    public Set<String> names() {
        return segments.stream().filter(s -> s.startsWith("{")).map(s -> s.substring(1, s.length() - 1))
                .collect(Collectors.toUnmodifiableSet());
    }

    /** 같은 수신 설정의 변수 후보를 경로 깊이별로 구분한다. */
    public int depth() {
        return segments.size();
    }

    /** 후보를 좁힐 고정 구간을 돌려준다. 변수 자리에는 비교할 문자열이 없어 null이다. */
    public String literalAt(int position) {
        String value = segments.get(position);
        return value.startsWith("{") ? null : value;
    }

    /** 고정 구간이 많은 후보를 먼저 판정한다. */
    public int variables() {
        return variables;
    }

    /** 한 요청이 두 패턴에 모두 일치할 수 있는지 검사한다. 서로 다른 변수 이름은 구별 근거가 아니다. */
    public boolean overlaps(HttpPathTemplate other) {
        if (depth() != other.depth()) return false;
        for (int i = 0; i < depth(); i++) {
            String left = segments.get(i);
            String right = other.segments.get(i);
            if (left.equals(right)) continue;
            if (left.isEmpty() || right.isEmpty() || (!left.startsWith("{") && !right.startsWith("{"))) return false;
        }
        return true;
    }

    /** 일치하지 않으면 null이다. 반환값은 URL 작성 시 구간별로 인코딩해야 하는 값이다. */
    public Map<String, String> match(PathContainer path) {
        var match = pattern.matchAndExtract(requireNonNull(path));
        return match == null ? null : match.getUriVariables();
    }
}
