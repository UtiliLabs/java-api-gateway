package io.utililabs.jag.policy.communication.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.communication.*;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 유형 전환으로 다른 정책을 덮어쓰거나 시스템 기본값을 해제하지 못하게 한다. */
public record CommunicationImportRule(ConfigurationType<@NonNull CommunicationPolicy> type)
        implements ConfigurationImportRule<@NonNull CommunicationPolicy> {
    @Override public void check(ManagementActor actor,String code,@NonNull CommunicationPolicy document,
                                ConfigurationItem<@NonNull CommunicationPolicy> before) {
        ConfigurationCode.require(code);
        if (!type.equals(document.typeKey().type())) throw SafeFailure.invalid("kind","통신 정책 유형을 확인하세요.");
        if (before!=null && before.document().enabled()!=document.enabled())
            actor.requireObject(type.menu()+":status",before.id());
        if (document instanceof TimeoutPolicy timeout && timeout.systemDefault()!=(before!=null
                && before.document() instanceof TimeoutPolicy current && current.systemDefault()))
            throw SafeFailure.invalid("systemDefault","시스템 기본 정책 지정은 바꿀 수 없습니다.");
    }
}
