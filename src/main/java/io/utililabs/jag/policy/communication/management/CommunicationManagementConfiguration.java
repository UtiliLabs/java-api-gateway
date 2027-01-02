package io.utililabs.jag.policy.communication.management;

import io.utililabs.jag.policy.communication.CommunicationPolicy.Kind;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 관리 노드만 입력 경계와 승인용 검증 규칙을 등록한다. */
@Configuration(proxyBeanMethods=false)
@Import({CommunicationOptions.class,CommunicationQuery.class,CommunicationWorkbookTemplate.class,CommunicationManagement.class,
        io.utililabs.jag.policy.communication.management.web.CommunicationController.class})
public class CommunicationManagementConfiguration {
    @Bean
    CommunicationImportRule timeoutInput() { return new CommunicationImportRule(Kind.TIMEOUT.type()); }
    @Bean
    CommunicationImportRule healthInput() { return new CommunicationImportRule(Kind.HEALTH.type()); }
    @Bean
    CommunicationImportRule circuitInput() { return new CommunicationImportRule(Kind.CB.type()); }
    @Bean
    CommunicationImportRule retryInput() { return new CommunicationImportRule(Kind.RETRY.type()); }
    @Bean
    CommunicationImportRule asyncInput() { return new CommunicationImportRule(Kind.ASYNC.type()); }
}
