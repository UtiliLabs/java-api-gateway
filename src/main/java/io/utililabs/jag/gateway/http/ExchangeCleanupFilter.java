package io.utililabs.jag.gateway.http;

import io.utililabs.jag.gateway.core.DefaultExchangeEngine;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import java.io.IOException;

/** 동기 MVC가 응답 쓰기에 진입하지 못한 경우에도 요청에 남은 거래 자원을 반환한다. */
public final class ExchangeCleanupFilter implements Filter {
    private final DefaultExchangeEngine engine;

    /** 업무 포트의 요청 종료 경계에서만 등록한다. */
    public ExchangeCleanupFilter(DefaultExchangeEngine engine) {
        this.engine = engine;
    }

    /** 정상 응답이 먼저 완료되면 엔진의 단회 종료 판정으로 중복 기록을 막는다. */
    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        try {
            chain.doFilter(request, response);
        } finally {
            if (request.getAttribute(HttpExchange.KEY) instanceof HttpExchange exchange) {
                request.removeAttribute(HttpExchange.KEY);
                engine.complete(exchange.context(), false);
            }
        }
    }
}
