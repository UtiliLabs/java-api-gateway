package io.utililabs.jag.oauth;

import io.utililabs.jag.oauth.internal.policy.*;
import io.utililabs.jag.oauth.internal.policy.web.PolicyController;
import org.springframework.context.annotation.*;

/** 관리 역할에서만 인증 정책 목록·엑셀·이관 입력 규칙을 조립한다. */
@Configuration(proxyBeanMethods=false)
@Import({PolicyManagement.class,PolicyQuery.class,PolicyController.class,PolicyWorkbookTemplate.class})
public class PolicyManagementConfiguration {
    @Bean PolicyImportRule serverPolicyInput() { return new PolicyImportRule(OAuthPolicyDocument.SERVER); }
    @Bean PolicyImportRule tokenPolicyInput() { return new PolicyImportRule(OAuthPolicyDocument.TOKEN); }
}
