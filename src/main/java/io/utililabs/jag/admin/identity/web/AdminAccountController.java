package io.utililabs.jag.admin.identity.web;

import java.util.Map;

import io.utililabs.jag.admin.identity.account.AccountSetupLinks;
import io.utililabs.jag.admin.identity.account.AdminAccountAction;
import io.utililabs.jag.admin.identity.account.AdminAccountActionService;
import io.utililabs.jag.admin.identity.account.AdminAccountActionService.Outcome;
import io.utililabs.jag.admin.identity.account.AdminAccountQuery;
import io.utililabs.jag.admin.identity.account.AdminAccountQuery.Detail;
import io.utililabs.jag.admin.identity.account.AdminAccountQuery.Row;
import io.utililabs.jag.admin.identity.account.AdminAccountService;
import io.utililabs.jag.admin.identity.account.AdminAccountService.Saved;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;

/** 사용자 관리 경로. 계정은 로그인 ID로 가리키고 내부 식별자는 내보내지 않는다. */
@ManagementApi
public class AdminAccountController {
    private static final String VIEW = "admin-accounts:view";
    private final ManagementGuard guard;
    private final AdminAccountQuery accounts;
    private final AdminAccountService service;
    private final AdminAccountActionService actions;

    AdminAccountController(ManagementGuard guard, AdminAccountQuery accounts, AdminAccountService service,
                           AdminAccountActionService actions) {
        this.guard = guard;
        this.accounts = accounts;
        this.service = service;
        this.actions = actions;
    }

    /** 조건에 맞는 계정 한 페이지를 돌려준다. */
    @GetMapping("/admins")
    PageResult<Row> list(@RequestParam MultiValueMap<String, String> request) {
        return guard.read(VIEW, actor -> accounts.list(actor,request));
    }

    /** 계정 상세와 조치 가능 여부를 돌려준다. */
    @GetMapping("/admins/{login}")
    Detail find(@PathVariable String login) {
        return guard.read(VIEW, actor -> accounts.find(actor, login));
    }

    /** 계정 등록과 비밀번호 초기화 전에 표시할 설치 정책이다. */
    @GetMapping("/admin-setup-policy")
    AccountSetupLinks.Policy policy() {
        return guard.read(VIEW, actor -> service.policy());
    }

    /** 직접 전달 설치에서만 링크를 한 번 보여 준다. 메일 채널 장애 시 이 경로로 우회할 수 없다. */
    @PostMapping("/admins/handover")
    @ResponseStatus(HttpStatus.CREATED)
    Saved handover(@RequestBody Confirmed body) {
        return service.register(body.values(), true, body.password());
    }

    /** 계정을 등록한다. */
    @PostMapping("/admins")
    @ResponseStatus(HttpStatus.CREATED)
    Saved register(@RequestBody Map<String, Object> body) {
        return service.register(body, false, null);
    }

    /** 계정을 고친다. */
    @PatchMapping("/admins/{login}")
    Saved edit(@PathVariable String login, @RequestHeader(name = "If-Match", required = false) String revision,
               @RequestBody Map<String, Object> body) {
        return service.edit(login, RowRevision.parse(revision), body);
    }

    /** 잠금 해제·초기화·중지 같은 조치를 실행한다. */
    @PostMapping("/admins/{login}/actions/{action}")
    Outcome act(@PathVariable String login, @PathVariable String action,
                @RequestHeader(name = "If-Match", required = false) String revision, @RequestBody Confirmed body) {
        return actions.act(login, AdminAccountAction.of(action).orElseThrow(SafeFailure::missing),
                RowRevision.parse(revision), body.password(), body.values());
    }

    /** 조치하는 관리자의 비밀번호와 사유다. */
    record Confirmed(char[] password, Map<String, Object> values) {}
}
