package io.utililabs.jag.oauth.internal.client;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.ClientDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import org.jspecify.annotations.NonNull;

/** 단건·엑셀·이관에서 신규 활성화와 기존 유형 변경을 동일하게 거절한다. */
public final class ClientImportRule implements ConfigurationImportRule<@NonNull ClientDocument> {
    @Override public ConfigurationType<@NonNull ClientDocument> type() { return ClientDocument.TYPE; }

    @Override public void check(ManagementActor actor,String code,@NonNull ClientDocument document,
                                ConfigurationItem<@NonNull ClientDocument> before) {
        ConfigurationCode.require(code);
        var profile=document.registration();
        if (profile==null) throw SafeFailure.invalid("registration","자체 인증 서버의 Client 설정이 필요합니다.");
        if (before==null) {
            if (document.enabled()) throw SafeFailure.invalid("enabled","새 Client는 미사용으로 등록하세요.");
            return;
        }
        var previous=before.document().registration();
        if (previous==null || previous.type()!=profile.type())
            throw SafeFailure.invalid("type","등록한 Client 유형은 변경할 수 없습니다.");
        if (before.document().enabled()!=document.enabled()) actor.requireObject("clients:status",before.id());
    }
}
