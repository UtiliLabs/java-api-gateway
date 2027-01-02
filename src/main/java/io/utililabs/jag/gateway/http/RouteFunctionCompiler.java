package io.utililabs.jag.gateway.http;

import static java.util.Objects.requireNonNull;
import java.net.URI;
import org.springframework.cloud.gateway.server.mvc.filter.BeforeFilterFunctions;
import org.springframework.cloud.gateway.server.mvc.handler.HandlerFunctions;
import org.springframework.web.servlet.function.HandlerFunction;
import org.springframework.web.servlet.function.ServerResponse;

/** 공통 SCG 함수는 첫 요청 전에 한 번 조립한다. 실제 목적지는 승인된 실행 계획에서만 얻는다. */
final class RouteFunctionCompiler {
    private RouteFunctionCompiler() {}

    static HandlerFunction<ServerResponse> compile(ExchangeFilter filter) {
        var placeholder = BeforeFilterFunctions.uri(requireNonNull(URI.create("https://jag.invalid")));
        var http = HandlerFunctions.http();
        return filter.apply(request -> http.handle(requireNonNull(placeholder.apply(request))));
    }
}
