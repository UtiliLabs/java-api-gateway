package io.utililabs.jag.admin.session;

import io.utililabs.jag.admin.session.web.AdminSessionCookies;
import jakarta.servlet.ServletContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 세션 권위와 쿠키 규칙을 조립한다. 필터는 보안 체인이 만들며 서블릿 컨테이너에 직접 등록하지 않는다. */
@Configuration(proxyBeanMethods = false)
public class AdminSessionConfiguration {
    @Bean
    AdminSessionService adminSessionService(JdbcClient db) {
        return new AdminSessionService(db);
    }

    @Bean
    AdminSessionCookies adminSessionCookies(ServletContext context) {
        return new AdminSessionCookies(context.getContextPath());
    }
}
