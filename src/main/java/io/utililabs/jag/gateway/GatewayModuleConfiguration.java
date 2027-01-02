package io.utililabs.jag.gateway;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.HttpChannels;
import io.utililabs.jag.apicatalog.TradeAccess;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.gateway.core.BodyBudget;
import io.utililabs.jag.gateway.authorization.CertificateTradeAccess;
import io.utililabs.jag.configuration.NodeReadiness;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import io.utililabs.jag.gateway.core.DefaultExchangeEngine;
import io.utililabs.jag.gateway.http.ExchangeCleanupFilter;
import io.utililabs.jag.gateway.http.ExchangeFilter;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import io.utililabs.jag.gateway.http.JagProxyExchange;
import io.utililabs.jag.gateway.http.SnapshotRouterFunction;
import io.utililabs.jag.transaction.DispatchLedger;
import java.util.Optional;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.cloud.gateway.server.mvc.filter.HttpHeadersFilter.RequestHttpHeadersFilter;
import org.springframework.cloud.gateway.server.mvc.filter.HttpHeadersFilter.ResponseHttpHeadersFilter;
import org.springframework.cloud.gateway.server.mvc.filter.RemoveHopByHopRequestHeadersFilter;
import org.springframework.cloud.gateway.server.mvc.filter.RemoveHopByHopResponseHeadersFilter;
import org.springframework.cloud.gateway.server.mvc.handler.ProxyExchangeHandlerFunction;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 업무 역할에서만 SCG 수신·표준 헤더 정리·전송과 거래 마감을 조립한다. 정적 외부 경로는 등록하지 않는다. */
@Configuration(proxyBeanMethods = false)
public class GatewayModuleConfiguration {
    @Bean
    CertificateTradeAccess certificateTradeAccess(ActiveConfiguration active, NodeReadiness readiness,
                                                   JdbcClient db, TransactionTemplate transaction) {
        return new CertificateTradeAccess(active, readiness, db, transaction);
    }

    @Bean
    DefaultExchangeEngine exchangeEngine(LocalNode node, NodeSettings settings, DispatchLedger ledger, HttpChannels channels) {
        // 세대 전환 중에도 하나의 노드 예산을 쓴다. 모음 본문은 최대 힙의 1/8까지 점유한다.
        return new DefaultExchangeEngine(node, settings.environment(), ledger, channels,
                new BodyBudget(Runtime.getRuntime().maxMemory() / 8));
    }

    @Bean
    SnapshotRouterFunction snapshotRouterFunction(ActiveConfiguration active, DefaultExchangeEngine engine,
                                                   Optional<TradeAccess> access) {
        return new SnapshotRouterFunction(active, engine, new ExchangeFilter(engine, access));
    }

    @Bean
    FilterRegistrationBean<ExchangeCleanupFilter> exchangeCleanup(DefaultExchangeEngine engine) {
        var registration = new FilterRegistrationBean<ExchangeCleanupFilter>(new ExchangeCleanupFilter(engine));
        registration.addUrlPatterns("/gateway/*");
        registration.setAsyncSupported(false);
        return registration;
    }

    @Bean
    JagProxyExchange jagProxyExchange(DefaultExchangeEngine engine) {
        return new JagProxyExchange(engine);
    }

    @Bean
    RemoveHopByHopRequestHeadersFilter requestHopHeaders() {
        return new RemoveHopByHopRequestHeadersFilter();
    }

    @Bean
    RemoveHopByHopResponseHeadersFilter responseHopHeaders() {
        return new RemoveHopByHopResponseHeadersFilter();
    }

    @Bean
    ProxyExchangeHandlerFunction proxyExchangeHandlerFunction(@NonNull JagProxyExchange proxy,
            @NonNull ObjectProvider<RequestHttpHeadersFilter> requests, @NonNull ObjectProvider<ResponseHttpHeadersFilter> responses) {
        return new ProxyExchangeHandlerFunction(proxy, requests, responses);
    }
}
