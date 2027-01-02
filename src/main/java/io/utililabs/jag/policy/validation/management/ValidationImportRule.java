package io.utililabs.jag.policy.validation.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.shared.ManagementActor;
import org.jspecify.annotations.NonNull;

/** 단건과 파일 경로에서 같은 업무 ID와 기존 객체의 상태 변경 권한을 검사한다. */
public final class ValidationImportRule implements ConfigurationImportRule<@NonNull ValidationDocument> {
    @Override public ConfigurationType<@NonNull ValidationDocument> type() { return ValidationDocument.TYPE; }

    @Override public void check(ManagementActor actor,String code,@NonNull ValidationDocument document,
                                ConfigurationItem<@NonNull ValidationDocument> before) {
        ConfigurationCode.require(code);
        if (before!=null && before.document().enabled()!=document.enabled())
            actor.requireObject(type().menu()+":status",before.id());
    }
}
