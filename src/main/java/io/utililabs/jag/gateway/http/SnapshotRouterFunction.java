package io.utililabs.jag.gateway.http;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.gateway.Arrival;
import io.utililabs.jag.gateway.HttpRoutePlans;
import io.utililabs.jag.gateway.core.DefaultExchangeEngine;
import jakarta.servlet.DispatcherType;
import java.time.Instant;
import java.util.Optional;
import org.springframework.core.Ordered;
import org.springframework.web.servlet.function.HandlerFunction;
import org.springframework.web.servlet.function.RouterFunction;
import org.springframework.web.servlet.function.ServerRequest;
import org.springframework.web.servlet.function.ServerResponse;

/** 관리·상태 경로는 기존 MVC로 보내고 업무 경로의 미매칭도 공통 거절 처리기로 보낸다. */
public final class SnapshotRouterFunction implements RouterFunction<ServerResponse>, Ordered {
    private final ActiveConfiguration active;
    private final DefaultExchangeEngine engine;
    private final HandlerFunction<ServerResponse> handler;

    /** 경로 교체는 설정 스냅샷이 담당하고 함수 조립은 한 번만 수행한다. */
    public SnapshotRouterFunction(ActiveConfiguration active, DefaultExchangeEngine engine, ExchangeFilter filter) {
        this.active = active;
        this.engine = engine;
        handler = RouteFunctionCompiler.compile(filter);
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }

    @Override
    public @NonNull Optional<HandlerFunction<ServerResponse>> route(@NonNull ServerRequest request) {
        var http = request.servletRequest();
        String prefix = http.getContextPath() + "/gateway";
        String uri = http.getRequestURI();
        if (http.getDispatcherType() != DispatcherType.REQUEST ||
                !(uri.equals(prefix) || uri.startsWith(prefix + "/"))) return requireNonNull(Optional.empty());
        // MVC 사전 경로 탐색으로 거래가 두 번 등록되지 않도록 실제 처리 시에만 채번한다.
        return requireNonNull(Optional.of(this::handle));
    }

    private ServerResponse handle(ServerRequest request) throws Exception {
        long start = System.nanoTime();
        Instant received = Instant.now();
        var http = request.servletRequest();
        var path = http.getRequestURI().substring(http.getContextPath().length() + "/gateway".length());
        var connector = java.net.InetAddress.ofLiteral(http.getLocalAddr()).getHostAddress() + ":" + http.getLocalPort();
        var arrival = new Arrival(received, start, connector, http.getMethod(), path.isEmpty() ? "/" : path,
                http.getQueryString(), http.getContentLengthLong(), RelayHeaders.size(request.headers().asHttpHeaders()),
                http.getRemoteAddr());
        var snapshot = active.current();
        var match = snapshot.part(HttpRoutePlans.Routes.class).index().lookup(connector, arrival.method(), arrival.rawPath());
        var context = engine.prepare(arrival, snapshot, match.plan());
        if (context == null) return ServerResponse.status(503).build();
        try (var _ = context.attach()) {
            http.setAttribute(HttpExchange.KEY, new HttpExchange(arrival, match, context));
            return handler.handle(request);
        } catch (Exception | Error failure) {
            engine.complete(context, false);
            throw failure;
        }
    }
}
