package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.CodeGroupBinding;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.policy.response.ResponseDocument;
import io.utililabs.jag.policy.response.ResponseSetting;
import org.jspecify.annotations.NonNull;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 관리와 실행 전용 노드 모두 같은 통신·응답 정책을 검증한다. */
@Configuration(proxyBeanMethods=false)
@Import(io.utililabs.jag.policy.communication.CommunicationConfiguration.class)
public class PolicyPlanConfiguration {
    @Bean
    ConfigurationType<@NonNull ResponseSetting> responsePolicyType() {
        return ResponseSetting.CODE;
    }

    @Bean
    ConfigurationType<@NonNull ResponseSetting> errorMessageType() {
        return ResponseSetting.MESSAGE;
    }

    @Bean
    CodeGroupBinding errorStages() {
        return CodeGroupBinding.of("ERROR_STAGE",ResponseDocument.Stage.class);
    }
}
