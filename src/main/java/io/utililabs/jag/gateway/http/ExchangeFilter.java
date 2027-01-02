package io.utililabs.jag.gateway.http;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.apicatalog.TradeAccess;
import io.utililabs.jag.gateway.core.DefaultExchangeEngine;
import io.utililabs.jag.gateway.core.StepResult;
import java.security.cert.X509Certificate;
import java.util.Optional;
import org.springframework.web.servlet.function.HandlerFilterFunction;
import org.springframework.web.servlet.function.HandlerFunction;
import org.springframework.web.servlet.function.ServerRequest;
import org.springframework.web.servlet.function.ServerResponse;

/** 호출 경로와 수신 한도를 검사한 다음 별도 거래 사용 권한을 확인한다. 판정할 수 없으면 대상을 호출하지 않는다. */
public final class ExchangeFilter implements HandlerFilterFunction<ServerResponse, ServerResponse> {
    private final DefaultExchangeEngine engine;
    private final Optional<TradeAccess> access;

    /** 권위 있는 인증 제공자가 없는 노드는 명시적으로 거절한다. */
    public ExchangeFilter(DefaultExchangeEngine engine, Optional<TradeAccess> access) {
        this.engine = engine;
        this.access = access;
    }

    @Override
    public ServerResponse filter(@NonNull ServerRequest request, @NonNull HandlerFunction<ServerResponse> next) throws Exception {
        var exchange = HttpExchange.from(request);
        var context = exchange.context();
        var arrival = exchange.arrival();
        var plan = context.plan();
        StepResult denial = switch (exchange.match().outcome()) {
            case NOT_FOUND -> engine.reject(context, 404, "ROUTE_NOT_FOUND");
            case INVALID_PATH -> engine.reject(context, 400, "INVALID_PATH");
            case METHOD_NOT_ALLOWED -> engine.reject(context, 405, "METHOD_NOT_ALLOWED");
            case FOUND -> null;
        };
        if (denial == null && arrival.headerBytes() > plan.receiver().maxHeaderBytes()) {
            denial = engine.reject(context, 431, "HEADERS_TOO_LARGE");
        }
        if (denial == null && arrival.length() > plan.requestLimit()) {
            denial = engine.reject(context, 413, "REQUEST_TOO_LARGE");
        }
        if (denial == null && !plan.networks().allows(arrival.peer())) {
            denial = engine.reject(context, 403, "SOURCE_IP_DENIED");
        }
        if (denial == null) {
            var evidence = request.servletRequest().getAttribute("jakarta.servlet.request.X509Certificate");
            var certificate = request.servletRequest().isSecure()
                    && !"NONE".equals(plan.receiver().clientCertificate())
                    && evidence instanceof X509Certificate[] chain && chain.length > 0 ? chain[0] : null;
            // 인증서 판정기는 OAuth 토큰을 검증하지 않는다. Scope를 요구하는 거래에 대체 인증을 허용하지 않는다.
            var decision = access.filter(_ -> plan.trade().requiredScope()==null).map(authority -> authority.decide(plan.version(), plan.source(), arrival.peer(), certificate))
                    .orElseGet(() -> TradeAccess.Result.reject(TradeAccess.Decision.UNAVAILABLE));
            context.authorize(decision);
            denial = switch (decision.decision()) {
                case UNAVAILABLE -> engine.reject(context, 503, "ACCESS_UNAVAILABLE");
                case UNAUTHENTICATED -> engine.reject(context, 401, "UNAUTHENTICATED");
                case DENIED -> engine.reject(context, 403, "FORBIDDEN");
                case GRANTED -> null;
            };
        }
        // 거래의 인증·권한 판정 후에만 중지를 알린다. 같은 Connector의 다른 경로는 계속 처리한다.
        if (denial == null && !plan.available()) denial = engine.reject(context, 503, "ADAPTER_STOPPED");
        if (denial == null) return next.handle(request);
        var response = new CompletingServerResponse(engine, context, denial);
        if (denial.status() == 405) response.headers().set("Allow", String.join(", ", exchange.match().allowed()));
        return response;
    }
}
