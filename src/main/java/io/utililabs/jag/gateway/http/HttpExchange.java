package io.utililabs.jag.gateway.http;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.apicatalog.HttpRouteIndex;
import io.utililabs.jag.gateway.Arrival;
import io.utililabs.jag.gateway.core.ExchangeContext;
import io.utililabs.jag.gateway.core.ExecutionPlan;
import org.springframework.web.servlet.function.ServerRequest;

/** 전역 변수와 재조회 없이 한 요청의 실행 계획을 필터와 송신기에 전달한다. */
record HttpExchange(Arrival arrival, HttpRouteIndex.Match<ExecutionPlan> match, ExchangeContext context) {
    static final @NonNull String KEY = requireNonNull(HttpExchange.class.getName());

    static HttpExchange from(ServerRequest request) {
        return (HttpExchange) request.attribute(KEY).orElseThrow();
    }
}
