package io.utililabs.jag.apicatalog;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.ConfigurationCode;
import io.utililabs.jag.configuration.ConfigurationImportRule;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;

/** 파일의 거래도 등록 ID와 경로 규칙을 따르며 참조는 묶음 전체를 구성한 뒤 확인한다. */
public final class TradeImportRule implements ConfigurationImportRule<@NonNull TradeDocument> {
    @Override
    public ConfigurationType<@NonNull TradeDocument> type() {
        return TradeDocument.TYPE;
    }

    @Override
    public void check(ManagementActor actor,String code,@NonNull TradeDocument document,ConfigurationItem<@NonNull TradeDocument> before) {
        ConfigurationCode.require(code);
        try {
            document.validatePaths();
        } catch (IllegalArgumentException failure) {
            throw SafeFailure.invalid("inboundPath","거래 수신·송신 경로와 변수 이름을 확인하세요.");
        }
        if (before!=null && before.document().enabled()!=document.enabled()) {
            actor.requireObject("apis:status",before.id());
        }
    }
}
