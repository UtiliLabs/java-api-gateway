package io.utililabs.jag.admin.web;

import io.utililabs.jag.admin.session.web.AdminSessionCookies;
import io.utililabs.jag.configuration.ActiveConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 보안 체인과 공통 오류 응답을 조립한다. */
@Configuration(proxyBeanMethods = false)
@Import({AdminSecurityConfiguration.class, AdminErrorAdvice.class, AdminChangeController.class,
        ListReportController.class, io.utililabs.jag.admin.report.ListReportService.class})
public class AdminWebConfiguration {
    @Bean
    AdminErrorResponse adminErrorResponse(AdminSessionCookies cookies, ActiveConfiguration active) {
        return new AdminErrorResponse(cookies, active);
    }
}
