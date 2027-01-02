package io.utililabs.jag.bootstrap.node;

import io.utililabs.jag.adapter.HttpChannels;
import io.utililabs.jag.gateway.GatewayModuleConfiguration;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.transaction.TransactionModuleConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;

/** 업무 역할에만 연결 풀과 HTTP 수신 경계를 조립한다. 설정 계산은 관리 역할과 공유한다. */
@Configuration(proxyBeanMethods = false)
@Conditional(GatewayNodeCondition.class)
@Import({TransactionModuleConfiguration.class, GatewayModuleConfiguration.class})
class GatewayNodeConfiguration {
    @Bean
    HttpChannels httpChannels(NodeSettings settings) {
        return new HttpChannels(settings.connectors().stream().mapToInt(NodeSettings.Connector::maxConnections)
                .reduce(0, Math::addExact));
    }
}
