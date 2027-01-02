package io.utililabs.jag.policy.extraction.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.shared.ManagementActor;
import org.jspecify.annotations.NonNull;

/** 단건과 파일 경로에서 같은 업무 ID와 기존 객체의 상태 변경 권한을 검사한다. */
public final class ValueItemImportRule implements ConfigurationImportRule<@NonNull ValueItemDocument> {
    @Override public ConfigurationType<@NonNull ValueItemDocument> type() { return ValueItemDocument.TYPE; }

    @Override public void check(ManagementActor actor,String code,@NonNull ValueItemDocument document,
                                ConfigurationItem<@NonNull ValueItemDocument> before) {
        ConfigurationCode.require(code);
        if (before!=null && before.document().enabled()!=document.enabled())
            actor.requireObject(type().menu()+":status",before.id());
    }
}
