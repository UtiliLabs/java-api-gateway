package io.utililabs.jag.gateway.http;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.gateway.core.DefaultExchangeEngine;
import java.io.IOException;
import java.net.URI;
import org.springframework.cloud.gateway.server.mvc.handler.ProxyExchange;
import org.springframework.http.HttpHeaders;
import org.springframework.web.servlet.function.ServerResponse;
import org.springframework.web.util.UriComponentsBuilder;

/** SCG 송신 확장점이다. 대상의 주소는 승인된 서버에서, 경로와 변수는 같은 세대의 매칭 결과에서 얻는다. */
public final class JagProxyExchange implements ProxyExchange {
    private final DefaultExchangeEngine engine;

    /** 송신과 재시도 판단은 공통 엔진 하나에 위임한다. */
    public JagProxyExchange(DefaultExchangeEngine engine) {
        this.engine = engine;
    }

    @Override
    public @NonNull ServerResponse exchange(@NonNull Request request) {
        var source = request.getServerRequest();
        var exchange = HttpExchange.from(source);
        var context = exchange.context();
        var arrival = exchange.arrival();
        var original = source.headers().asHttpHeaders();
        var headers = RelayHeaders.copy(request.getHeaders(), original.get(HttpHeaders.CONNECTION));
        var servlet = source.servletRequest();
        try {
            boolean entity = arrival.length() > 0 || original.containsHeader(HttpHeaders.TRANSFER_ENCODING)
                    || (arrival.length() < 0 && servlet.getProtocol().startsWith("HTTP/2"));
            var input = entity ? servlet.getInputStream() : null;
            var result = engine.dispatch(context, arrival, input, headers, base -> destination(exchange, base));
            var response = new CompletingServerResponse(engine, context, result);
            request.getResponseConsumers().forEach(consumer -> consumer.accept(response, response));
            return response;
        } catch (IOException disconnected) {
            return new CompletingServerResponse(engine, context, engine.reject(context, 400, "SOURCE_IO"));
        }
    }

    /** 기본은 원시 경로와 Query를 보존한다. 명시한 대상 경로가 있을 때만 변수 값을 구간별로 인코딩한다. */
    private static URI destination(HttpExchange exchange, URI base) {
        var arrival = exchange.arrival();
        var plan = exchange.context().plan();
        String path;
        if (plan.trade().targetPath() == null) {
            String prefix = base.getRawPath();
            if (prefix.endsWith("/")) prefix = prefix.substring(0, prefix.length() - 1);
            path = prefix + arrival.rawPath();
        } else {
            path = UriComponentsBuilder.fromPath(requireNonNull(plan.outboundPath(base))).encode()
                    .buildAndExpand(requireNonNull(exchange.match().variables())).toUriString();
        }
        String query = arrival.rawQuery() == null ? "" : "?" + arrival.rawQuery();
        URI uri = URI.create(base.getScheme() + "://" + base.getRawAuthority() + path + query);
        if (uri.getRawFragment() != null) throw new IllegalArgumentException("대상 URI에 조각을 사용할 수 없습니다.");
        return uri;
    }
}
