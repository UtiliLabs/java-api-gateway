package io.utililabs.jag.admin.web;

import org.jspecify.annotations.NonNull;
import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

/** 세션 확인 중 DB가 끊기는 것처럼 Controller에 닿기 전에 생긴 실패도 같은 형식으로 응답한다. */
final class AdminFailureFilter extends OncePerRequestFilter {
    private final AdminErrorResponse errors;

    AdminFailureFilter(AdminErrorResponse errors) {
        this.errors = errors;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull FilterChain chain)
            throws ServletException, IOException {
        try {
            chain.doFilter(request, response);
        } catch (RuntimeException failure) {
            errors.write(failure, request, response);
        }
    }
}
