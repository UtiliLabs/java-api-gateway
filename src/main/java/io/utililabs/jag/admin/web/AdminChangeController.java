package io.utililabs.jag.admin.web;

import io.utililabs.jag.admin.guard.AdminChangeLedger;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** 응답을 받지 못한 변경이 실제로 저장되었는지 확인하는 조회다. 본인이 보낸 요청만 확인할 수 있다. */
@ManagementApi
class AdminChangeController {
    private static final int MAX_KEY = 64;
    private final ManagementGuard guard;
    private final AdminChangeLedger ledger;

    AdminChangeController(ManagementGuard guard, AdminChangeLedger ledger) {
        this.guard = guard;
        this.ledger = ledger;
    }

    /** 저장되지 않았거나 아직 처리 중이면 done이 거짓이다. 거짓만으로 미실행을 확정하거나 자동으로 다시 보내지 않는다. */
    @GetMapping("/changes/{key}")
    Result find(@PathVariable String key) {
        return guard.signedIn(actor -> new Result(key.length() <= MAX_KEY && ledger.done(actor.userId(), key)));
    }

    /** 확인한 저장 결과다. */
    record Result(boolean done) {}
}
