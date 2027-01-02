package io.utililabs.jag.admin.session.web;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.admin.session.AdminSessionService.Ticket;
import io.utililabs.jag.admin.session.SessionCredential;
import io.utililabs.jag.shared.ManagementApi;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.util.WebUtils;

/**
 * 관리 콘솔의 세션 쿠키와 CSRF 쿠키를 한곳에서 읽고 쓴다. 세션 쿠키는 스크립트가 읽을 수 없고 관리 API 경로에만 전송된다.
 * CSRF 쿠키는 화면이 읽어 헤더로 되돌려 보낸다. 세션을 새로 발급할 때마다 두 값을 함께 바꾼다.
 */
public final class AdminSessionCookies {
    /** 화면이 변경 요청에 CSRF 값을 싣는 헤더다. */
    public static final String CSRF_HEADER = "X-JAG-CSRF";
    private static final String SESSION = "__Secure-jag-admin";
    private static final String CSRF = "__Secure-jag-csrf";
    private final String sessionPath;
    private final CookieCsrfTokenRepository csrf = CookieCsrfTokenRepository.withHttpOnlyFalse();

    /** 배포 문맥 경로를 쿠키 범위에 넣는다. 같은 호스트의 다른 웹 앱에는 쿠키가 전송되지 않는다. */
    public AdminSessionCookies(String contextPath) {
        sessionPath = contextPath + ManagementApi.ROOT;
        csrf.setCookieName(CSRF);
        csrf.setHeaderName(CSRF_HEADER);
        csrf.setCookiePath(contextPath + "/admin");
        csrf.setCookieCustomizer(cookie -> cookie.secure(true).sameSite("Strict"));
    }

    /** 보안 체인이 같은 쿠키 설정으로 CSRF 값을 검사하게 한다. */
    public CookieCsrfTokenRepository csrfTokens() {
        return csrf;
    }

    /** 두 쿠키가 모두 있을 때만 자격을 만든다. 값이 비었거나 형식이 틀리면 인증되지 않은 요청이다. */
    public Optional<SessionCredential> read(@NonNull HttpServletRequest request) {
        var session = WebUtils.getCookie(request, SESSION);
        var token = csrf.loadToken(request);
        if (session == null || session.getValue().isBlank() || session.getValue().length() > 512 || token == null) {
            return Optional.empty();
        }
        return Optional.of(SessionCredential.of(session.getValue(), token.getToken()));
    }

    /** 새 세션에 묶을 CSRF 값을 만든다. {@link #write}를 부르기 전에는 응답에 싣지 않는다. */
    public CsrfToken newCsrf(@NonNull HttpServletRequest request) {
        return csrf.generateToken(request);
    }

    /** 발급이 확정된 뒤 세션과 CSRF 쿠키를 함께 내려보낸다. 브라우저를 닫으면 사라진다. */
    public void write(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response, Ticket ticket, CsrfToken token) {
        csrf.saveToken(token, request, response);
        response.addHeader(HttpHeaders.SET_COOKIE, session(ticket.raw()).build().toString());
    }

    /** 로그아웃하거나 세션이 무효가 되면 세션 쿠키를 지운다. 로그인 화면이 쓸 CSRF 쿠키는 남긴다. */
    public void clear(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        if (WebUtils.getCookie(request, SESSION) != null) {
            response.addHeader(HttpHeaders.SET_COOKIE, session("").maxAge(0).build().toString());
        }
    }

    private ResponseCookie.ResponseCookieBuilder session(String value) {
        return ResponseCookie.from(SESSION, value).path(sessionPath).secure(true).httpOnly(true).sameSite("Strict");
    }
}
