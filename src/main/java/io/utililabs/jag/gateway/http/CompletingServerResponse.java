package io.utililabs.jag.gateway.http;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.gateway.core.CompletionGuard;
import io.utililabs.jag.gateway.core.DefaultExchangeEngine;
import io.utililabs.jag.gateway.core.ExchangeContext;
import io.utililabs.jag.gateway.core.StepResult;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.cloud.gateway.server.mvc.handler.ProxyExchange;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.function.ServerResponse;

/** 응답 쓰기·예외·연결 종료를 실행 엔진의 단일 완료 처리로 모은다. 전송이 시작된 뒤에는 새 오류 본문을 쓰지 않는다. */
final class CompletingServerResponse implements ServerResponse, ProxyExchange.Response {
    private final DefaultExchangeEngine engine;
    private final ExchangeContext exchange;
    private final StepResult result;
    private final @NonNull HttpHeaders headers = new HttpHeaders();
    private final CompletionGuard writing = new CompletionGuard();

    CompletingServerResponse(DefaultExchangeEngine engine, ExchangeContext exchange, StepResult result) {
        this.engine = engine;
        this.exchange = exchange;
        this.result = result;
        result.headers().forEach((key, values) -> headers.addAll(java.util.Objects.requireNonNull(key), java.util.Objects.requireNonNull(values)));
    }

    @Override
    public @NonNull HttpStatusCode getStatusCode() {
        return statusCode();
    }

    @Override
    public @NonNull HttpStatusCode statusCode() {
        return HttpStatusCode.valueOf(result.status());
    }

    @Override
    public @NonNull HttpHeaders headers() {
        return headers;
    }

    @Override
    public @NonNull HttpHeaders getHeaders() {
        // SCG가 출력 헤더를 교체해도 원래 대상 응답은 보존한다.
        var original = new HttpHeaders();
        result.headers().forEach((key, values) -> original.addAll(java.util.Objects.requireNonNull(key), java.util.Objects.requireNonNull(values)));
        return original;
    }

    @Override
    public @NonNull MultiValueMap<String, Cookie> cookies() {
        return new LinkedMultiValueMap<>();
    }

    @Override
    public ModelAndView writeTo(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull Context context) throws IOException {
        if (!writing.claim()) throw new IllegalStateException("이미 처리한 거래 응답입니다.");
        boolean delivered = false;
        try (var _ = exchange.attach()) {
            try {
                response.setStatus(result.status());
                var safe = RelayHeaders.copy(headers, result.headers().entrySet().stream()
                        .filter(h -> h.getKey().equalsIgnoreCase("Connection")).flatMap(h -> h.getValue().stream()).toList());
                safe.forEach((name, values) -> values.forEach(value -> response.addHeader(name, value)));
                if (!"HEAD".equals(request.getMethod()) && result.status() != 204 && result.status() != 304) {
                    result.body().writeTo(response.getOutputStream());
                }
                response.flushBuffer();
                delivered = true;
                return null;
            } finally {
                engine.complete(exchange, delivered);
            }
        }
    }
}
