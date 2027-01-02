package io.utililabs.jag.oauth.internal.policy;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;

/** 파일의 유형 표시와 실제 내용이 다르면 저장하지 않는다. 상태 변경과 참조 권한은 공통 저장기가 판정한다. */
public record PolicyImportRule(ConfigurationType<@NonNull OAuthPolicyDocument> type)
        implements ConfigurationImportRule<@NonNull OAuthPolicyDocument> {
    /** 유형이 다른 정책으로 덮어쓰거나 승인되지 않은 보호 영역을 이관할 수 없다. */
    @Override public void check(ManagementActor actor,String code,@NonNull OAuthPolicyDocument policy,
                                ConfigurationItem<@NonNull OAuthPolicyDocument> before) {
        ConfigurationCode.require(code);
        if (!type.equals(policy.policyType()) || before!=null && !type.equals(before.document().policyType()))
            throw SafeFailure.invalid("type","인증 정책 유형을 변경할 수 없습니다.");
        if (policy.access()!=null && !java.util.Objects.equals(policy.access().refresh(),
                before==null?null:before.document().access().refresh()))
            throw SafeFailure.invalid("refresh","갱신 정책은 단건 편집에서만 변경할 수 있습니다.");
        if (policy.server()!=null && (!policy.server().grants().equals(java.util.List.of(OAuthPolicyDocument.Grant.CLIENT_CREDENTIALS))
                || before!=null && !before.document().server().grants().equals(policy.server().grants())))
            throw SafeFailure.invalid("grants","사용자 인증과 갱신 설정은 보호된 단건 등록 경로에서 관리하세요.");
    }
}
