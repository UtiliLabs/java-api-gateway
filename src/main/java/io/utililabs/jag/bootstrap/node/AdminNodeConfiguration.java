package io.utililabs.jag.bootstrap.node;

import java.util.stream.Collectors;

import io.utililabs.jag.apicatalog.TradeImportRule;
import io.utililabs.jag.adapter.AdapterManagementConfiguration;
import io.utililabs.jag.transfer.TransferModuleConfiguration;
import io.utililabs.jag.admin.AdminModuleConfiguration;
import io.utililabs.jag.approval.ApprovalModuleConfiguration;
import io.utililabs.jag.admin.SetupLinkDelivery;
import io.utililabs.jag.admin.AdminModuleSettings;
import io.utililabs.jag.admin.AdminModuleSettings.Brand;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditModuleConfiguration;
import io.utililabs.jag.audit.AuditOutcome;
import io.utililabs.jag.configuration.CodeGroupBinding;
import io.utililabs.jag.configuration.ConfigurationAdminConfiguration;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import org.springframework.context.annotation.Bean;
import io.utililabs.jag.policy.response.ResponseSetting;
import io.utililabs.jag.traffic.TrafficDocument;
import io.utililabs.jag.traffic.management.TrafficImportRule;
import io.utililabs.jag.policy.response.management.ResponseImportRule;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;

/** 관리 노드에 필요한 업무 모듈을 한곳에서 연결한다. 모듈은 설정 키를 직접 읽지 않고 여기서 정한 값만 받는다. */
@Configuration(proxyBeanMethods = false)
@Conditional(AdminNodeCondition.class)
@Import({AuditModuleConfiguration.class, AdminModuleConfiguration.class, ConfigurationAdminConfiguration.class,
        ApprovalModuleConfiguration.class, AdapterManagementConfiguration.class, io.utililabs.jag.oauth.PolicyManagementConfiguration.class, TransferModuleConfiguration.class, TradeImportRule.class,
        io.utililabs.jag.apicatalog.TradeWorkbookTemplate.class,
        io.utililabs.jag.policy.extraction.management.GidOrderManagement.class,
        io.utililabs.jag.policy.extraction.management.web.GidOrderController.class,
        io.utililabs.jag.policy.extraction.management.ValueItemQuery.class,
        io.utililabs.jag.policy.extraction.management.ValueItemManagement.class,
        io.utililabs.jag.policy.extraction.management.web.ValueItemController.class,
        io.utililabs.jag.policy.extraction.management.ValueItemWorkbookTemplate.class,
        io.utililabs.jag.policy.extraction.management.ValueItemImportRule.class,
        io.utililabs.jag.policy.validation.management.ValidationQuery.class,
        io.utililabs.jag.policy.assignment.management.AssignmentQuery.class,
        io.utililabs.jag.policy.validation.management.ValidationManagement.class,
        io.utililabs.jag.policy.assignment.management.AssignmentManagement.class,
        io.utililabs.jag.policy.validation.management.web.ValidationController.class,
        io.utililabs.jag.policy.assignment.management.web.AssignmentController.class,
        io.utililabs.jag.policy.validation.management.ValidationWorkbookTemplate.class,
        io.utililabs.jag.policy.assignment.management.AssignmentWorkbookTemplate.class,
        io.utililabs.jag.policy.validation.management.ValidationImportRule.class,
        io.utililabs.jag.policy.communication.management.CommunicationManagementConfiguration.class,
        io.utililabs.jag.logconfig.management.LogManagementConfiguration.class,
        io.utililabs.jag.traffic.management.TrafficQuery.class,
        io.utililabs.jag.traffic.management.TrafficManagement.class,
        io.utililabs.jag.traffic.management.web.TrafficController.class,
        io.utililabs.jag.traffic.management.TrafficWorkbookTemplate.class,
        io.utililabs.jag.policy.response.management.ResponseQuery.class,
        io.utililabs.jag.policy.response.management.ResponseManagement.class,
        io.utililabs.jag.policy.response.management.web.ResponseController.class,
        io.utililabs.jag.policy.response.management.ResponseWorkbookTemplate.class,
        io.utililabs.jag.policy.assignment.management.AssignmentImportRule.class,
        io.utililabs.jag.operations.OperationsManagementConfiguration.class})
class AdminNodeConfiguration {
    /** 환경 코드는 설치할 때 정한 값과 같아야 한다. 생략하거나 잘못 적으면 기동을 멈춘다. */
    @Bean
    TrafficImportRule trafficPolicyInput() { return new TrafficImportRule(TrafficDocument.POLICY); }

    @Bean
    TrafficImportRule capacityGroupInput() { return new TrafficImportRule(TrafficDocument.GROUP); }

    @Bean
    ResponseImportRule responseCodeInput() { return new ResponseImportRule(ResponseSetting.CODE); }

    @Bean
    ResponseImportRule responseMessageInput() { return new ResponseImportRule(ResponseSetting.MESSAGE); }

    @Bean
    AdminModuleSettings adminModuleSettings(Environment env) {
        var modules = FeatureModule.configured(env);
        return new AdminModuleSettings(
                DeploymentEnvironment.valueOf(env.getRequiredProperty("jag.environment")).name(),
                modules.stream().map(value -> value.name()).collect(Collectors.toSet()), FeatureModule.disabledMenus(modules),
                new Brand(env.getProperty("jag.instance.purpose", "Gateway"),
                        env.getProperty("jag.ui.theme.primary", "#2f5fe3"),
                        env.getProperty("jag.ui.theme.nav", "#0c1a33")));
    }

    /** 메일 전달을 처음 요청할 때만 설정을 읽는다. 직접 전달은 중계 서버가 필요 없다. */
    @Bean
    @org.springframework.context.annotation.Lazy
    SetupLinkDelivery setupLinkDelivery(Environment env) {
        return AccountMailDelivery.configured(env);
    }

    /** 관리 노드가 관측 기간을 지원하는 값과 대조한다. */
    @Bean
    CodeGroupBinding dashboardWindowCodes() {
        return CodeGroupBinding.of("DASHBOARD_WINDOW", io.utililabs.jag.operations.ObservationWindow.class);
    }

    /** 감사 모듈의 코드와 조립 단계에서 대조한다. */
    @Bean
    CodeGroupBinding auditActionCodes() {
        return CodeGroupBinding.of("AUDIT_ACTION", AuditAction.class);
    }

    @Bean
    CodeGroupBinding auditResultCodes() {
        return CodeGroupBinding.of("AUDIT_RESULT", AuditOutcome.class);
    }
}
