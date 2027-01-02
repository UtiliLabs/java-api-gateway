package io.utililabs.jag.shared.excel;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** 파일을 만들 때의 권한만 요청 안에 보관한다. 개인정보·파일 내용·인증 수단은 포함하지 않는다. */
public final class DownloadAccess {
    private final UUID user;
    private final UUID session;
    private final String environment;
    private final Set<String> permissions;
    private final Map<String,ObjectAccess> scopes;

    /** 서버가 확정한 불변 권한 집합을 참조한다. 연관 설정의 권한도 검색 결과에 영향을 준다. */
    public DownloadAccess(ManagementActor actor) {
        user=actor.userId();
        session=actor.sessionId();
        environment=actor.environment();
        permissions=actor.permissions();
        scopes=actor.scopes();
    }

    /** 생성과 성공 감사 사이에 로그인이나 실효 범위가 달라지면 파일 전달을 거절한다. */
    public void verify(ManagementActor actor) {
        if (!user.equals(actor.userId()) || !session.equals(actor.sessionId()) || !environment.equals(actor.environment())
                || !permissions.equals(actor.permissions()) || !scopes.equals(actor.scopes())) throw SafeFailure.forbidden();
    }
}
