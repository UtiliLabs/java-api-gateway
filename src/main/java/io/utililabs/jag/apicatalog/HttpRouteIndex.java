package io.utililabs.jag.apicatalog;

import org.jspecify.annotations.Nullable;
import io.utililabs.jag.apicatalog.routing.HttpPathTemplate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.http.server.PathContainer;

/** 한 활성 구성의 HTTP 수신 색인이다. 조회 중에 DB·패턴 컴파일·전체 거래 순회가 없다. */
public final class HttpRouteIndex<T> {
    /** 수신 통신 설정마다 독립인 경로와 메서드다. plan은 해당 구성에 고정된 실행 계획이다. */
    public record Route<T>(String source, String method, String path, T plan) {
        /** 설정 누락은 색인을 만들기 전에 차단한다. */
        public Route {
            if (source.isBlank() || method.isBlank() || path.isBlank()) throw new IllegalArgumentException("수신 거래 식별값 누락");
            Objects.requireNonNull(plan);
        }
    }

    /** 설정을 고칠 수 있도록 실제 충돌한 실행 계획을 보존한다. 경로 변수 값은 예외에 넣지 않는다. */
    public static final class Conflict extends IllegalArgumentException {
        @java.io.Serial private static final long serialVersionUID = 1L;
        private final transient Object plan;

        private Conflict(Object plan, String message) {
            super(message);
            this.plan = plan;
        }

        /** 충돌한 후보의 업무 식별자를 얻기 위한 계획이다. */
        public Object plan() {
            return plan;
        }
    }

    /** 없는 경로와 지원하지 않는 메서드, 잘못된 경로를 구분해 공통 거절 처리로 전달한다. */
    public enum Outcome { FOUND, NOT_FOUND, METHOD_NOT_ALLOWED, INVALID_PATH }

    /** 일치한 경우에만 plan이 있다. allowed는 같은 수신 경로의 Allow 응답에 쓴다. */
    public record Match<T>(Outcome outcome, @Nullable T plan, Map<String, String> variables, Set<String> allowed) {
        /** 요청별 변수를 다른 요청이나 후속 처리에서 수정할 수 없게 한다. */
        public Match {
            variables = Map.copyOf(variables);
            allowed = Set.copyOf(allowed);
        }
    }

    private record PathKey(String source, String path) {}
    private record Bucket(String source, int depth) {}
    private record Candidate<T>(HttpPathTemplate template, Map<String, T> plans) {}
    private final Map<PathKey, Map<String, T>> exact;
    private final Map<Bucket, SegmentIndex<T>> dynamic;

    /** 같은 깊이에서 후보를 가장 많이 구분하는 위치 하나를 고른다. 변수 후보는 복제하지 않는다. */
    private record SegmentIndex<T>(int position, Map<String, List<Candidate<T>>> fixed, List<Candidate<T>> fallback) {
        static <T> SegmentIndex<T> compile(int depth, List<Candidate<T>> entries) {
            int best = 0;
            int score = 0;
            for (int i = 0; i < depth; i++) {
                var values = new java.util.HashSet<String>();
                for (var entry : entries) {
                    String literal = entry.template().literalAt(i);
                    if (literal != null) values.add(literal);
                }
                if (values.size() > score) {
                    score = values.size();
                    best = i;
                }
            }
            var fixed = new HashMap<String, List<Candidate<T>>>();
            var fallback = new ArrayList<Candidate<T>>();
            entries.sort(Comparator.comparingInt(c -> c.template().variables()));
            for (var entry : entries) {
                String key = entry.template().literalAt(best);
                if (key == null) fallback.add(entry);
                else fixed.computeIfAbsent(key, _ -> new ArrayList<>()).add(entry);
            }
            fixed.replaceAll((_, value) -> List.copyOf(value));
            return new SegmentIndex<>(best, Map.copyOf(fixed), List.copyOf(fallback));
        }

        Match<T> find(PathContainer path, String method, Set<String> allowed) {
            // 경로 요소는 구분자와 실제 구간이 번갈아 나온다. 마지막 슬래시 다음 빈 구간만 요소가 없다.
            int index = position * 2 + 1;
            var parts = path.elements();
            String key = index < parts.size() ? ((PathContainer.PathSegment) parts.get(index)).valueToMatch() : "";
            var local = fixed.getOrDefault(key, List.of());
            int left = 0;
            int right = 0;
            // 두 목록을 합쳐 복사하지 않고 변수 개수가 적은 순으로 판정한다.
            while (left < local.size() || right < fallback.size()) {
                boolean useLocal = right == fallback.size() || left < local.size()
                        && local.get(left).template().variables() <= fallback.get(right).template().variables();
                var entry = useLocal ? local.get(left++) : fallback.get(right++);
                var variables = entry.template().match(path);
                if (variables == null) continue;
                var plan = entry.plans().get(method);
                if (plan != null) return new Match<>(Outcome.FOUND, plan, variables, entry.plans().keySet());
                allowed.addAll(entry.plans().keySet());
            }
            return null;
        }
    }

    /** 같은 우선순위·메서드에서 모호한 후보가 있으면 이전 스냅샷을 유지하도록 생성을 거절한다. */
    public HttpRouteIndex(Collection<Route<T>> routes) {
        var paths = new HashMap<PathKey, Map<String, T>>();
        for (var route : routes) {
            var key = new PathKey(route.source(), route.path());
            if (paths.computeIfAbsent(key, _ -> new HashMap<>()).putIfAbsent(route.method(), route.plan()) != null) {
                throw new Conflict(route.plan(), "같은 수신 설정에 동일한 호출 경로와 메서드가 있습니다.");
            }
        }
        var fixed = new HashMap<PathKey, Map<String, T>>();
        var buckets = new HashMap<Bucket, List<Candidate<T>>>();
        paths.forEach((key, methods) -> {
            var template = new HttpPathTemplate(key.path());
            if (template.variables() == 0) {
                fixed.put(key, Map.copyOf(methods));
                return;
            }
            var bucket = new Bucket(key.source(), template.depth());
            var entries = buckets.computeIfAbsent(bucket, _ -> new ArrayList<>());
            for (var other : entries) {
                if (template.variables() == other.template().variables() && template.overlaps(other.template())) {
                    for (var method : methods.keySet()) {
                        if (other.plans().containsKey(method)) {
                            throw new Conflict(methods.get(method), "같은 수신 설정에서 구별할 수 없는 변수 경로가 있습니다.");
                        }
                    }
                }
            }
            entries.add(new Candidate<>(template, Map.copyOf(methods)));
        });
        var indexes = new HashMap<Bucket, SegmentIndex<T>>();
        buckets.forEach((key, list) -> indexes.put(key, SegmentIndex.compile(key.depth(), list)));
        exact = Map.copyOf(fixed);
        dynamic = Map.copyOf(indexes);
    }

    /** Query를 제외한 업무 경로를 조회한다. 변수와 고정 경로를 같은 규칙으로 한 번만 디코딩한다. */
    public Match<T> lookup(String source, String method, String rawPath) {
        if (!rawPath.startsWith("/") || rawPath.contains("//") || rawPath.indexOf(';') >= 0) return invalid();
        PathContainer path;
        try {
            path = PathContainer.parsePath(rawPath);
        } catch (IllegalArgumentException malformed) {
            return invalid();
        }
        int depth = 0;
        var decoded = new StringBuilder(rawPath.length());
        for (var element : path.elements()) {
            if (element instanceof PathContainer.PathSegment segment) {
                String value = segment.valueToMatch();
                if (value.equals(".") || value.equals("..") || value.chars().anyMatch(c ->
                        Character.isISOControl(c) || "/\\;%".indexOf(c) >= 0)) return invalid();
                decoded.append(value);
            } else {
                depth++;
                decoded.append('/');
            }
        }
        var methods = exact.get(new PathKey(source, decoded.toString()));
        if (methods != null && methods.containsKey(method)) {
            return new Match<>(Outcome.FOUND, methods.get(method), Map.of(), methods.keySet());
        }
        var allowed = new java.util.HashSet<String>();
        if (methods != null) allowed.addAll(methods.keySet());
        var candidates = dynamic.get(new Bucket(source, depth));
        if (candidates != null) {
            var match = candidates.find(path, method, allowed);
            if (match != null) return match;
        }
        return new Match<>(allowed.isEmpty() ? Outcome.NOT_FOUND : Outcome.METHOD_NOT_ALLOWED, null, Map.of(), allowed);
    }

    private Match<T> invalid() {
        return new Match<>(Outcome.INVALID_PATH, null, Map.of(), Set.of());
    }
}
