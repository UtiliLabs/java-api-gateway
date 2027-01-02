package io.utililabs.jag.oauth.internal.scope;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.ScopeDocument;
import io.utililabs.jag.shared.*;

/** 외부 파일로 내부 코드를 지정해 다른 발급 서버의 권한 관계를 덮어쓸 수 없다. */
public final class ScopeImportRule implements ConfigurationImportRule<@NonNull ScopeDocument> {
    @Override public ConfigurationType<@NonNull ScopeDocument> type() { return ScopeDocument.TYPE; }

    @Override public void check(ManagementActor actor,String code,@NonNull ScopeDocument document,ConfigurationItem<@NonNull ScopeDocument> before) {
        if (!code.equals(ScopeReference.key(document.serverId(),document.scope()))
                || before!=null && (!before.code().equals(code) || !before.document().server().equals(document.server())))
            throw SafeFailure.invalid("scope","등록된 인증 서버와 Scope ID는 변경할 수 없습니다.");
    }
}
