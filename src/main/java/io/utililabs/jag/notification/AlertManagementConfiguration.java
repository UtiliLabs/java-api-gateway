package io.utililabs.jag.notification;

import io.utililabs.jag.notification.rule.management.*;
import io.utililabs.jag.notification.channel.*;
import io.utililabs.jag.keymaterial.AlertProtection;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 설정을 편집하는 노드에만 양식과 조건 시험 API를 조립한다. */
@Configuration(proxyBeanMethods=false)
@Import({AlertProtection.class,AlertAddresses.class,AlertSecrets.class,AlertChannelRule.class,
        AlertGroupManagement.class,AlertGroupQuery.class,AlertMembers.class,
        io.utililabs.jag.notification.channel.web.AlertGroupController.class,
        AlertChoices.class,AlertRuleQuery.class,AlertRuleImportRule.class,AlertRuleWorkbookTemplate.class,
        AlertRuleManagement.class,io.utililabs.jag.notification.rule.management.web.AlertRuleController.class})
public class AlertManagementConfiguration {}
