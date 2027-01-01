package io.utililabs.jag.bootstrap.web;

import jakarta.servlet.DispatcherType;
import java.util.EnumSet;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.env.Environment;

/** 컨테이너의 모든 요청·재진입에 동일한 접근 경계를 가장 먼저 설치한다. */
@Configuration(proxyBeanMethods = false)
class ConnectorConfiguration {
    @Bean
    FilterRegistrationBean<ConnectorBoundaryFilter> connectorBoundary(Environment environment) {
        var registration = new FilterRegistrationBean<>(new ConnectorBoundaryFilter(environment));
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        registration.setDispatcherTypes(EnumSet.allOf(DispatcherType.class));
        registration.addUrlPatterns("/*");
        return registration;
    }
}
