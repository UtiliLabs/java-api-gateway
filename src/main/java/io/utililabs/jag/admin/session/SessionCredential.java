package io.utililabs.jag.admin.session;

/**
 * 요청 쿠키가 제시한 세션과 CSRF 값의 다이제스트다. 원문은 필터를 벗어나지 않는다.
 * 세션을 훔쳐도 같은 브라우저의 CSRF 쿠키가 없으면 쓸 수 없도록 두 값을 항상 함께 대조한다.
 */
public record SessionCredential(byte[] session, byte[] csrf) {
    /** 쿠키 원문으로 만든다. 비었거나 지나치게 긴 값은 인증되지 않은 요청으로 거절한다. */
    public static SessionCredential of(String session, String csrf) {
        return new SessionCredential(AdminSessionService.hash(session), AdminSessionService.hash(csrf));
    }

    /** 다이제스트도 진단 출력에 남기지 않는다. */
    @Override
    public String toString() {
        return "SessionCredential[protected]";
    }
}
