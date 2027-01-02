package io.utililabs.jag.policy;

import io.utililabs.jag.policy.response.ResponseSetting;
import io.utililabs.jag.policy.response.management.ResponseImportRule;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 거래 정책 관리 API·양식과 검사기를 소유 모듈 내부에서 조립한다. */
@Configuration(proxyBeanMethods=false)
@Import({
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
        io.utililabs.jag.policy.response.management.ResponseQuery.class,
        io.utililabs.jag.policy.response.management.ResponseManagement.class,
        io.utililabs.jag.policy.response.management.web.ResponseController.class,
        io.utililabs.jag.policy.response.management.ResponseWorkbookTemplate.class,
        io.utililabs.jag.policy.assignment.management.AssignmentImportRule.class})
public class ResponseAdminConfiguration {
    @Bean
    ResponseImportRule responseCodeInput() { return new ResponseImportRule(ResponseSetting.CODE); }

    @Bean
    ResponseImportRule responseMessageInput() { return new ResponseImportRule(ResponseSetting.MESSAGE); }
}
