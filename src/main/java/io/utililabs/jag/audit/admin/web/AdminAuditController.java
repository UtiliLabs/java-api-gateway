package io.utililabs.jag.audit.admin.web;

import io.utililabs.jag.audit.admin.AdminAuditQuery;
import io.utililabs.jag.audit.admin.AdminAuditQuery.Row;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import java.util.UUID;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

/** 관리자 작업 이력 조회. 수정과 삭제 경로는 제공하지 않는다. */
@ManagementApi
public class AdminAuditController {
    private static final String VIEW = "admin-audit:view";
    private final ManagementGuard guard;
    private final AdminAuditQuery events;

    AdminAuditController(ManagementGuard guard, AdminAuditQuery events) {
        this.guard = guard;
        this.events = events;
    }

    /** 기간과 조건에 맞는 작업 이력 한 페이지를 돌려준다. */
    @GetMapping("/audit-events")
    PageResult<Row> list(@RequestParam MultiValueMap<String, String> request) {
        return guard.history(VIEW, actor -> events.list(actor, request));
    }

    /** 작업 이력 한 건의 상세를 돌려준다. */
    @GetMapping("/audit-events/{id}")
    Row find(@PathVariable UUID id) {
        return guard.read(VIEW, actor -> events.find(actor, id));
    }
}
