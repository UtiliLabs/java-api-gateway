package io.utililabs.jag.notification;

import io.utililabs.jag.notification.rule.*;

import io.utililabs.jag.configuration.CodeGroupBinding;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.notification.channel.AlertDestination;
import org.jspecify.annotations.NonNull;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 관리 저장·승인과 노드 적재 모두 같은 알림 참조 관계를 검증한다. */
@Configuration(proxyBeanMethods=false)
public class AlertConfiguration {
    @Bean ConfigurationType<@NonNull AlertRule> alertRuleType() { return AlertRule.TYPE; }
    @Bean ConfigurationType<@NonNull AlertDestination> alertDestinationType() { return AlertDestination.TYPE; }
    @Bean CodeGroupBinding alertSeverity() { return CodeGroupBinding.of("ALERT_SEVERITY",AlertRule.Severity.class); }
    @Bean CodeGroupBinding alertScopes() { return CodeGroupBinding.of("ALERT_SCOPE",AlertRule.Scope.class); }
    @Bean CodeGroupBinding alertMetrics() { return CodeGroupBinding.of("ALERT_METRIC",AlertRule.Metric.class); }
    @Bean CodeGroupBinding alertProbes() { return CodeGroupBinding.of("ALERT_PROBE",AlertCondition.Probe.class); }
    @Bean CodeGroupBinding alertSignals() {
        return new CodeGroupBinding("ALERT_SIGNAL",java.util.Set.of("OPEN","CLEAR","MISSING"));
    }
    @Bean AlertPlans alertPlans() { return new AlertPlans(); }
}
