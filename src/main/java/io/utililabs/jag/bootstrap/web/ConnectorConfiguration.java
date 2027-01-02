package io.utililabs.jag.bootstrap.web;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.NodeReadiness;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import io.utililabs.jag.bootstrap.node.NodeRole;
import org.springframework.web.multipart.support.StandardServletMultipartResolver;
import java.util.EnumSet;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.env.Environment;

/** 컨테이너의 모든 요청·재진입에 동일한 접근 경계를 가장 먼저 설치한다. */
@Configuration(proxyBeanMethods = false)
class ConnectorConfiguration {
    /** 관리 파일 업로드에만 Servlet 파서를 쓴다. 업무 multipart의 경계·헤더·인코딩은 송신까지 그대로 둔다. */
    @Bean
    StandardServletMultipartResolver multipartResolver() {
        return new StandardServletMultipartResolver() {
            @Override
            public boolean isMultipart(@NonNull HttpServletRequest request) {
                return request.getAttribute(ConnectorBoundaryFilter.ROLE) == NodeRole.ADMIN && super.isMultipart(request);
            }
        };
    }

    @Bean
    FilterRegistrationBean<ConnectorBoundaryFilter> connectorBoundary(Environment environment, NodeReadiness readiness) {
        var registration = new FilterRegistrationBean<ConnectorBoundaryFilter>(new ConnectorBoundaryFilter(environment, readiness));
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        registration.setDispatcherTypes(EnumSet.of(DispatcherType.REQUEST, DispatcherType.ASYNC, DispatcherType.ERROR, DispatcherType.FORWARD, DispatcherType.INCLUDE));
        registration.addUrlPatterns("/*");
        return registration;
    }
}
