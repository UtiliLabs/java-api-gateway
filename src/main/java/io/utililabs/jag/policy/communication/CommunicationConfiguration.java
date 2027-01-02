package io.utililabs.jag.policy.communication;

import io.utililabs.jag.configuration.*;
import org.jspecify.annotations.NonNull;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 관리 전용과 업무 전용 노드가 같은 설정 유형 및 보호 코드 계약을 사용한다. */
@Configuration(proxyBeanMethods=false)
public class CommunicationConfiguration {
    @Bean
    ConfigurationType<@NonNull CommunicationPolicy> timeoutType() { return CommunicationPolicy.Kind.TIMEOUT.type(); }

    @Bean
    ConfigurationType<@NonNull CommunicationPolicy> healthType() { return CommunicationPolicy.Kind.HEALTH.type(); }

    @Bean
    ConfigurationType<@NonNull CommunicationPolicy> circuitType() { return CommunicationPolicy.Kind.CB.type(); }

    @Bean
    ConfigurationType<@NonNull CommunicationPolicy> retryType() { return CommunicationPolicy.Kind.RETRY.type(); }

    @Bean
    ConfigurationType<@NonNull CommunicationPolicy> asyncType() { return CommunicationPolicy.Kind.ASYNC.type(); }

    @Bean
    CodeGroupBinding communicationTypes() { return CodeGroupBinding.of("COMM_POLICY_TYPE",CommunicationPolicy.Kind.class); }

    @Bean
    CodeGroupBinding healthModes() { return CodeGroupBinding.of("HTTP_HEALTH",HealthPolicy.Mode.class); }

    @Bean
    CommunicationPlans communicationPlans(org.springframework.beans.factory.ObjectProvider<CommunicationPlans.CallbackAuthority> checks) {
        return new CommunicationPlans(checks.orderedStream().toList());
    }
}
