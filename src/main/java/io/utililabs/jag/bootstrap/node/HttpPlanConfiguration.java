package io.utililabs.jag.bootstrap.node;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.traffic.TrafficDocument;
import io.utililabs.jag.traffic.TrafficLimits;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.response.ResponseDocument;
import io.utililabs.jag.policy.response.ResponseSetting;
import io.utililabs.jag.policy.AssignmentDocument;
import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValidationPlans;
import io.utililabs.jag.policy.GidOrderDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.CodeGroupBinding;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.gateway.HttpRoutePlans;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.oauth.ClientDocument;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 관리 전용 인스턴스에서도 거래 저장 전에 같은 문서를 검증한다. 소켓·풀·처리 스레드는 만들지 않는다. */
@Configuration(proxyBeanMethods = false)
@org.springframework.context.annotation.Import({io.utililabs.jag.oauth.PolicyConfiguration.class,
        io.utililabs.jag.policy.communication.CommunicationConfiguration.class,
        io.utililabs.jag.logconfig.policy.LogPolicyConfiguration.class})
class HttpPlanConfiguration {
    @Bean
    ConfigurationType<@NonNull TrafficDocument> trafficPolicyType() { return TrafficDocument.POLICY; }

    @Bean
    ConfigurationType<@NonNull TrafficDocument> capacityGroupType() { return TrafficDocument.GROUP; }

    @Bean
    io.utililabs.jag.traffic.TrafficPlans trafficPlans() { return new io.utililabs.jag.traffic.TrafficPlans(); }

    @Bean
    CodeGroupBinding trafficPeriod() {
        return new CodeGroupBinding("TRAFFIC_PERIOD",java.util.Set.of("SECOND","MINUTE"));
    }

    @Bean
    CodeGroupBinding trafficScopes() { return CodeGroupBinding.of("TRAFFIC_SCOPE",TrafficDocument.Scope.class); }

    @Bean
    CodeGroupBinding trafficOverflow() { return CodeGroupBinding.of("OVERFLOW_ACTION",TrafficLimits.Overflow.class); }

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

    @Bean
    ConfigurationType<@NonNull AssignmentDocument> assignmentType() { return AssignmentDocument.TYPE; }

    @Bean
    io.utililabs.jag.policy.AssignmentPlans assignmentPlans() { return new io.utililabs.jag.policy.AssignmentPlans(); }

    @Bean
    CodeGroupBinding assignmentTargets() { return CodeGroupBinding.of("ASSIGN_TARGET",AssignmentDocument.Target.class); }

    @Bean
    CodeGroupBinding headerActions() { return actions("HEADER_ACTION",AssignmentDocument.Target.HEADER); }

    @Bean
    CodeGroupBinding bodyActions() { return actions("BODY_ACTION",AssignmentDocument.Target.JSON_BODY); }

    private static CodeGroupBinding actions(String group,AssignmentDocument.Target target) {
        return new CodeGroupBinding(group,AssignmentDocument.Action.allowed(target).stream()
                .map(action->action.name()).collect(java.util.stream.Collectors.toSet()));
    }

    @Bean
    CodeGroupBinding assignmentSources() { return CodeGroupBinding.of("ASSIGN_SOURCE",AssignmentDocument.Source.class); }

    @Bean
    CodeGroupBinding assignmentBase() { return CodeGroupBinding.of("FORWARD_BASE",AssignmentDocument.Base.class); }

    @Bean
    CodeGroupBinding assignmentConflicts() { return CodeGroupBinding.of("ASSIGN_CONFLICT",AssignmentDocument.Conflict.class); }

    @Bean
    ConfigurationType<@NonNull ValidationDocument> validationType() { return ValidationDocument.TYPE; }

    @Bean
    ValidationPlans validationPlans() { return new ValidationPlans(); }

    @Bean
    CodeGroupBinding validationTypes() { return CodeGroupBinding.of("VALIDATION_TYPE",ValidationDocument.DataType.class); }

    @Bean
    CodeGroupBinding comparisonOperators() { return CodeGroupBinding.of("COMPARE_OP",ValidationDocument.Operator.class); }

    @Bean
    CodeGroupBinding validationLogic() { return CodeGroupBinding.of("LOGIC_OP",ValidationDocument.Logic.class); }

    @Bean
    CodeGroupBinding lengthUnits() { return CodeGroupBinding.of("LENGTH_UNIT",ValueItemDocument.Unit.class); }

    @Bean
    CodeGroupBinding validationConditions() {
        // 문서 코덱이 허용한 하위 유형만 편집 화면에 제공한다.
        var ids=new java.util.HashSet<String>();
        for (var annotation:ValidationDocument.Condition.class.getDeclaredAnnotations()) {
            if (annotation instanceof com.fasterxml.jackson.annotation.JsonSubTypes types)
                for (var type:types.value()) ids.add(type.name());
        }
        if (ids.isEmpty()) throw new IllegalStateException("검증 조건 유형 등록을 확인하세요.");
        return new CodeGroupBinding("CONDITION_KIND",ids);
    }

    @Bean
    ConfigurationType<@NonNull GidOrderDocument> gidOrderType() { return GidOrderDocument.TYPE; }

    @Bean
    ConfigurationType<@NonNull ValueItemDocument> valueItemType() {
        return ValueItemDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull AdapterDocument> adapterDocumentType() {
        return AdapterDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull TradeDocument> tradeDocumentType() {
        return TradeDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull ClientDocument> clientDocumentType() {
        return ClientDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull CertificateDocument> certificateDocumentType() {
        return CertificateDocument.TYPE;
    }

    @Bean
    CodeGroupBinding valueItemTypeCodes() {
        return CodeGroupBinding.of("VALUE_TYPE", ValueItemDocument.ValueType.class);
    }

    @Bean
    CodeGroupBinding valueItemDirection() {
        return CodeGroupBinding.of("VALUE_DIRECTION", ValueItemDocument.Direction.class);
    }

    @Bean
    CodeGroupBinding valueItemPurpose() {
        return CodeGroupBinding.of("VALUE_PURPOSE", ValueItemDocument.Purpose.class);
    }

    @Bean
    CodeGroupBinding valueItemSensitivity() {
        return CodeGroupBinding.of("VALUE_SENSITIVITY", ValueItemDocument.Sensitivity.class);
    }

    @Bean
    CodeGroupBinding httpTransferCodes() {
        return CodeGroupBinding.of("API_TRANSFER", TradeDocument.Transfer.class);
    }

    @Bean
    CodeGroupBinding targetBalanceCodes() {
        return CodeGroupBinding.of("TARGET_BALANCE", HttpClientChannel.Balance.class);
    }

    @Bean
    HttpRoutePlans httpRoutePlans(NodeSettings node) {
        return new HttpRoutePlans(node);
    }
}
