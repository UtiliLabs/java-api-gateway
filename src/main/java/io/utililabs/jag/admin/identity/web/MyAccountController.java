package io.utililabs.jag.admin.identity.web;

import org.jspecify.annotations.NonNull;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import io.utililabs.jag.admin.identity.MyAccountService;
import io.utililabs.jag.admin.identity.MyAccountService.Connection;
import io.utililabs.jag.admin.identity.MyAccountService.Profile;
import io.utililabs.jag.admin.identity.web.AdminLoginController.PasswordChange;
import io.utililabs.jag.admin.session.web.AdminAuthentication;
import io.utililabs.jag.admin.session.web.AdminRequestTrace;
import io.utililabs.jag.admin.session.web.AdminSessionCookies;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.RowRevision;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;

/** 로그인한 본인의 계정 경로. 대상 계정을 입력으로 받지 않으므로 다른 사람의 계정에는 쓸 수 없다. */
@ManagementApi
public class MyAccountController {
    private final MyAccountService account;
    private final AdminSessionCookies cookies;

    MyAccountController(MyAccountService account, AdminSessionCookies cookies) {
        this.account = account;
        this.cookies = cookies;
    }

    /** 본인 정보를 읽는다. */
    @GetMapping("/me")
    Profile profile() {
        return account.profile();
    }

    /** 이름과 연락처를 바꾼다. */
    @PatchMapping("/me")
    Profile update(@RequestHeader(name = "If-Match", required = false) String revision, @RequestBody Confirmed body) {
        return account.update(body.password(), InputDocument.of(body.values()), RowRevision.parse(revision));
    }

    /** 비밀번호를 바꾸고 로그인 화면으로 돌려보낸다. */
    @PostMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@RequestBody PasswordChange body, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        try {
            account.changePassword(AdminAuthentication.current().subject(), body.current(), body.next(),
                    body.confirmation(), AdminRequestTrace.of(request));
            cookies.clear(request, response);
        } finally {
            AdminLoginController.wipe(body.current(), body.next(), body.confirmation());
        }
    }

    /** 추가 인증 교체를 시작한다. 기존 인증 코드나 복구 코드도 확인한다. */
    @PostMapping("/me/mfa")
    Enrollment prepareMfa(@RequestBody MfaChange body, @NonNull HttpServletRequest request) {
        var prepared = account.prepareMfa(AdminAuthentication.current().subject(), body.password(), body.code(),
                body.recovery(), AdminRequestTrace.of(request));
        return new Enrollment(prepared.uri(), prepared.pending());
    }

    /** 새 기기의 코드를 확인해 교체를 마친다. 모든 접속이 끝나므로 복구 코드를 보관한 뒤 다시 로그인한다. */
    @PostMapping("/me/mfa/confirm")
    Replaced replaceMfa(@RequestBody MfaConfirmation body, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) {
        var codes = account.replaceMfa(AdminAuthentication.current().subject(), body.pending(), body.code(),
                AdminRequestTrace.of(request));
        cookies.clear(request, response);
        return new Replaced(codes);
    }

    /** 본인의 접속 세션을 읽는다. */
    @GetMapping("/me/sessions")
    List<Connection> connections() {
        return account.connections();
    }

    /** 다른 접속 하나를 끝낸다. */
    @PostMapping("/me/sessions/{id}/revoke")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disconnect(@PathVariable UUID id, @RequestBody Confirmed body) {
        account.disconnect(id, body.password(), InputDocument.of(body.values()));
    }

    /** 본인 비밀번호와 바꿀 값이다. */
    record Confirmed(char[] password, Map<String, Object> values) {}

    /** 추가 인증 교체를 시작할 때의 본인 확인 입력이다. */
    record MfaChange(char[] password, String code, boolean recovery) {}

    /** 새 등록 정보다. pending은 같은 세션에서 확인할 때만 쓸 수 있다. */
    record Enrollment(String uri, String pending) {}

    /** 새 기기에서 확인한 코드다. */
    record MfaConfirmation(String pending, String code) {}

    /** 한 번만 보이는 새 복구 코드다. */
    record Replaced(List<String> recoveryCodes) {}
}
