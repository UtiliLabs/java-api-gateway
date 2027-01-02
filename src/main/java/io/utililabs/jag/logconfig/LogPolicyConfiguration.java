package io.utililabs.jag.logconfig;

import io.utililabs.jag.logconfig.policy.*;

import io.utililabs.jag.configuration.CodeGroupBinding;
import io.utililabs.jag.configuration.ConfigurationType;
import org.jspecify.annotations.NonNull;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 관리 노드와 게이트웨이가 같은 정책과 보호 코드로 로그 설정을 해석한다. */
@Configuration(proxyBeanMethods=false)
public class LogPolicyConfiguration {
    @Bean
    ConfigurationType<@NonNull LogPolicy> logPolicyType() { return LogPolicy.TYPE; }

    @Bean
    LogPlans logPlans(java.util.Optional<LogPlans.Protection> protection) { return new LogPlans(protection); }

    @Bean
    CodeGroupBinding logModes() { return CodeGroupBinding.of("LOG_STORE",DatabaseCapture.Mode.class); }

    @Bean
    CodeGroupBinding logCapture() { return CodeGroupBinding.of("LOG_CAPTURE",DatabaseCapture.Capture.class); }

    @Bean
    CodeGroupBinding logScope() { return CodeGroupBinding.of("LOG_SCOPE",LogPolicy.Scope.class); }
}
