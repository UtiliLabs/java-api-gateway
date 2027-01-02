package io.utililabs.jag.oauth;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.keymaterial.SigningKeyCatalog;
import io.utililabs.jag.oauth.internal.policy.PolicyIndex;
import org.springframework.context.annotation.*;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.*;

/** 모든 역할이 같은 입력과 검증 규칙을 사용하되 정책 검증은 발급 경로나 연결을 열지 않는다. */
@Configuration(proxyBeanMethods=false)
@Import({SigningKeyCatalog.class,PolicyIndex.Compiler.class})
public class PolicyConfiguration {
    @Bean ConfigurationType<OAuthPolicyDocument> authServerType() { return SERVER; }
    @Bean ConfigurationType<OAuthPolicyDocument> accessPolicyType() { return TOKEN; }
    @Bean CodeGroupBinding grantCodes() { return CodeGroupBinding.of("OAUTH_GRANT",Grant.class); }
    @Bean CodeGroupBinding algorithmCodes() { return CodeGroupBinding.of("SIGN_ALGORITHM",Algorithm.class); }
    @Bean CodeGroupBinding formatCodes() { return CodeGroupBinding.of("TOKEN_FORMAT",Format.class); }
}
