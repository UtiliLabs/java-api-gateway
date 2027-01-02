package io.utililabs.jag.admin.identity.web;

import org.jspecify.annotations.NonNull;
import java.util.Arrays;
import java.util.List;

import io.utililabs.jag.admin.AdminModuleSettings;
import io.utililabs.jag.admin.AdminModuleSettings.Brand;
import io.utililabs.jag.admin.identity.AdminAuthenticationService;
import io.utililabs.jag.admin.identity.AdminAuthenticationService.Progress;
import io.utililabs.jag.admin.identity.AdminAuthenticationService.Stage;
import io.utililabs.jag.admin.identity.SessionView;
import io.utililabs.jag.admin.identity.SessionViewQuery;
import io.utililabs.jag.admin.session.web.AdminAuthentication;
import io.utililabs.jag.admin.session.web.AdminRequestTrace;
import io.utililabs.jag.admin.session.SessionDevice;
import io.utililabs.jag.admin.session.web.AdminSessionCookies;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;

/**
 * 로그인과 로그아웃 경로. 비밀번호 확인부터 추가 인증·최초 변경까지는 제한 세션으로만 이어지고, 단계가 끝날 때마다
 * 세션과 CSRF 값을 새로 발급한다. 입력한 비밀번호 배열은 처리 결과와 관계없이 지운다.
 */
@ManagementApi
public class AdminLoginController {
    private final AdminAuthenticationService authentication;
    private final SessionViewQuery views;
    private final AdminSessionCookies cookies;
    private final ManagementGuard guard;
    private final Brand brand;

    AdminLoginController(AdminAuthenticationService authentication, SessionViewQuery views, AdminSessionCookies cookies,
                         ManagementGuard guard, AdminModuleSettings settings) {
        this.authentication = authentication;
        this.views = views;
        this.cookies = cookies;
        this.guard = guard;
        this.brand = settings.brand();
    }

    /**
     * 화면을 열거나 새로고침할 때 현재 로그인 상태를 돌려준다. 로그인 전이거나 인증 단계가 남았으면 session이 null이고
     * 화면은 로그인부터 다시 시작한다. 이 응답이 로그인 요청에 쓸 CSRF 쿠키도 함께 만든다.
     */
    @GetMapping("/session")
    Opening open() {
        return AdminAuthentication.completed()
                ? guard.signedIn(actor -> new Opening(brand, views.view(actor.userId(), actor.login())))
                : new Opening(brand, null);
    }

    /** 아이디와 비밀번호를 확인한다. */
    @PostMapping("/login")
    Step login(@RequestBody Credentials body, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        try {
            var csrf = cookies.newCsrf(request);
            return advance(authentication.login(body.login(), body.password(), csrf.getToken(),
                    AdminRequestTrace.of(request), SessionDevice.from(request.getHeader("User-Agent"))),
                    csrf, request, response);
        } finally {
            wipe(body.password());
        }
    }

    /** 인증 코드나 복구 코드를 확인한다. 최초 등록이면 새 복구 코드를 한 번만 돌려준다. */
    @PostMapping("/login/mfa")
    Step verify(@RequestBody Verification body, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        var csrf = cookies.newCsrf(request);
        return advance(authentication.verify(AdminAuthentication.current().credential(), csrf.getToken(), body.code(),
                body.recovery(), AdminRequestTrace.of(request), SessionDevice.from(request.getHeader("User-Agent"))),
                    csrf, request, response);
    }

    /** 최초이거나 만료된 비밀번호를 바꾼다. 성공하면 로그인부터 다시 시작한다. */
    @PostMapping("/login/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@RequestBody PasswordChange body, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        try {
            var current = AdminAuthentication.current();
            authentication.changePassword(current.subject(), current.credential(), body.current(), body.next(),
                    body.confirmation(), AdminRequestTrace.of(request));
            cookies.clear(request, response);
        } finally {
            wipe(body.current(), body.next(), body.confirmation());
        }
    }

    /** 일회용 설정 링크로 비밀번호를 정한다. 링크 값은 주소가 아니라 본문으로만 받는다. */
    @PostMapping("/login/setup")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setup(@RequestBody Setup body, @NonNull HttpServletRequest request) {
        try {
            authentication.setup(body.token(), body.next(), body.confirmation(), AdminRequestTrace.of(request));
        } finally {
            wipe(body.next(), body.confirmation());
        }
    }

    /** 현재 세션을 끝낸다. 추가 인증 단계에서 취소할 때도 쓴다. */
    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        authentication.logout(AdminAuthentication.current().subject(), AdminRequestTrace.of(request));
        cookies.clear(request, response);
    }

    private Step advance(Progress progress, CsrfToken csrf, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        cookies.write(request, response, progress.ticket(), csrf);
        return new Step(progress.stage(), progress.uri(), progress.recoveryCodes(), progress.session());
    }

    static void wipe(char[]... secrets) {
        for (char[] secret : secrets) {
            if (secret != null) {
                Arrays.fill(secret, '\0');
            }
        }
    }

    /** 첫 화면에 필요한 표시 값과 로그인 상태다. */
    record Opening(Brand brand, SessionView session) {}

    /** 한 단계를 마친 결과다. uri와 recoveryCodes는 한 번만 내려가며 다시 조회할 수 없다. */
    record Step(Stage stage, String uri, List<String> recoveryCodes, SessionView session) {
        /** 인증 입력과 일회용 발급 값을 진단 문자열에서 제외한다. */
        @Override
        public String toString() {
            return "Step[protected]";
        }
    }

    /** 로그인 입력이다. */
    record Credentials(String login, char[] password) {
        /** 인증 입력과 일회용 발급 값을 진단 문자열에서 제외한다. */
        @Override
        public String toString() {
            return "Credentials[protected]";
        }
    }

    /** 추가 인증 입력이다. recovery가 참이면 복구 코드로 확인한다. */
    record Verification(String code, boolean recovery) {
        /** 인증 입력과 일회용 발급 값을 진단 문자열에서 제외한다. */
        @Override
        public String toString() {
            return "Verification[protected]";
        }
    }

    /** 비밀번호 변경 입력이다. */
    record PasswordChange(char[] current, char[] next, char[] confirmation) {
        /** 인증 입력과 일회용 발급 값을 진단 문자열에서 제외한다. */
        @Override
        public String toString() {
            return "PasswordChange[protected]";
        }
    }

    /** 설정 링크 입력이다. */
    record Setup(String token, char[] next, char[] confirmation) {
        /** 인증 입력과 일회용 발급 값을 진단 문자열에서 제외한다. */
        @Override
        public String toString() {
            return "Setup[protected]";
        }
    }
}
