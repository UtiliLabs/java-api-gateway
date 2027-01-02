package io.utililabs.jag.notification.rule.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.notification.rule.AlertRule;
import io.utililabs.jag.shared.ManagementActor;
import org.jspecify.annotations.NonNull;

/** 파일과 단건 편집에서 사용 여부 변경도 별도로 인가한다. */
public final class AlertRuleImportRule implements ConfigurationImportRule<@NonNull AlertRule> {
    @Override public ConfigurationType<@NonNull AlertRule> type() { return AlertRule.TYPE; }

    @Override public void check(ManagementActor actor,String code,@NonNull AlertRule document,
                                ConfigurationItem<@NonNull AlertRule> before) {
        ConfigurationCode.require(code);
        if (before!=null && before.document().enabled()!=document.enabled())
            actor.requireObject(type().menu()+":status",before.id());
    }
}
