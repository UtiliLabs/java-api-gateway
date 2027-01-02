package io.utililabs.jag.admin.session.web;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.admin.session.AdminSessionService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 쿠키가 가리키는 세션을 DB에서 확인해 현재 요청의 인증으로 올린다. 세션이 없거나 끝났으면 익명으로 두고
 * 뒤따르는 인가 단계가 거절하게 한다. 요청이 끝나면 보안 체인이 문맥을 비운다.
 */
public final class AdminSessionFilter extends OncePerRequestFilter {
    private final AdminSessionService sessions;
    private final AdminSessionCookies cookies;

    /** 세션 권위와 쿠키 규칙을 받는다. 필터 인스턴스는 관리 보안 체인에만 등록한다. */
    public AdminSessionFilter(AdminSessionService sessions, AdminSessionCookies cookies) {
        this.sessions = sessions;
        this.cookies = cookies;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull FilterChain chain)
            throws ServletException, IOException {
        cookies.read(request).ifPresent(credential -> sessions.authenticate(credential).ifPresent(subject -> {
            var context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(new AdminAuthentication(subject, credential));
            SecurityContextHolder.setContext(context);
        }));
        chain.doFilter(request, response);
    }
}
