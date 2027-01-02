package io.utililabs.jag.traffic.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.traffic.TrafficDocument;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 정책과 공유 그룹의 식별자 및 사용 변경 권한을 단건과 일괄 저장에서 대조한다. */
public record TrafficImportRule(ConfigurationType<@NonNull TrafficDocument> type)
        implements ConfigurationImportRule<@NonNull TrafficDocument> {
    @Override public void check(ManagementActor actor,String code,@NonNull TrafficDocument document,
                                ConfigurationItem<@NonNull TrafficDocument> before) {
        ConfigurationCode.require(code);
        if (!type.equals(document.definition())) throw SafeFailure.invalid("scope","정책과 그룹의 유형을 바꿀 수 없습니다.");
        if (before!=null && before.document().enabled()!=document.enabled())
            actor.requireObject(type.menu()+":status",before.id());
    }
}
