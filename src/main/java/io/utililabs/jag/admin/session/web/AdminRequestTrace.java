package io.utililabs.jag.admin.session.web;

import org.jspecify.annotations.NonNull;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.MDC;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 관리 요청마다 추적 값을 만들어 응답 헤더·오류 본문·감사·로그를 잇는다. 클라이언트가 보낸 추적 값은 믿지 않는다.
 * 같은 변경을 두 번 보냈는지 구별하는 멱등 키는 화면이 만들며 형식이 맞을 때만 받아들인다.
 */
public final class AdminRequestTrace extends OncePerRequestFilter {
    /** 응답에 싣는 추적 헤더다. */
    public static final String HEADER = "X-JAG-Trace";
    /** 변경 요청을 식별하는 멱등 키 헤더다. */
    public static final String IDEMPOTENCY = "Idempotency-Key";
    private static final String ATTRIBUTE = AdminRequestTrace.class.getName();
    private static final String FIELD = "traceId";
    private static final Pattern KEY = Pattern.compile("[A-Za-z0-9_-]{16,64}");

    /** 현재 요청의 추적 값이다. 추적 필터를 거치지 않은 요청이면 빈 문자열이다. */
    public static String of(HttpServletRequest request) {
        return request.getAttribute(ATTRIBUTE) instanceof String id ? id : "";
    }

    /** 형식이 맞는 멱등 키다. 없거나 형식이 틀리면 null이다. */
    public static String idempotencyKey(HttpServletRequest request) {
        String key = request.getHeader(IDEMPOTENCY);
        return key != null && KEY.matcher(key).matches() ? key : null;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull FilterChain chain)
            throws ServletException, IOException {
        String id = UUID.randomUUID().toString();
        request.setAttribute(ATTRIBUTE, id);
        response.setHeader(HEADER, id);
        String previous = MDC.get(FIELD);
        MDC.put(FIELD, id);
        try {
            chain.doFilter(request, response);
        } finally {
            // 플랫폼 스레드를 다시 쓰므로 다음 요청의 로그에 이전 값이 남지 않게 한다.
            if (previous == null) MDC.remove(FIELD);
            else MDC.put(FIELD, previous);
        }
    }
}
