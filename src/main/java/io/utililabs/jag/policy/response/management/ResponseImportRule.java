package io.utililabs.jag.policy.response.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.response.ResponseSetting;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 설정 형식과 권한을 일치시킨다. 파일의 유형만 바꾸어 다른 설정의 변경 권한을 얻을 수 없다. */
public record ResponseImportRule(ConfigurationType<@NonNull ResponseSetting> type)
        implements ConfigurationImportRule<@NonNull ResponseSetting> {
    @Override public void check(ManagementActor actor,String code,@NonNull ResponseSetting document,
                                ConfigurationItem<@NonNull ResponseSetting> before) {
        ConfigurationCode.require(code);
        if (!type.equals(document.definition())) throw SafeFailure.invalid("kind","응답 설정의 저장 유형을 확인하세요.");
        if (before!=null && before.document().enabled()!=document.enabled())
            actor.requireObject(type.menu()+":status",before.id());
    }
}
