package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.OperatingChoices;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 전체 환경에 적용되는 운영 선택의 조회·변경을 담당한다. 그룹의 개별 허용·거부는 바꾸지 않는다. */
public final class OperatingChoiceService {
    private static final String CHANGE = "role-groups:grant";
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final AdministrationAudit audit;

    OperatingChoiceService(ManagementGuard guard, JdbcClient db, AdministrationAudit audit) {
        this.guard = guard;
        this.db = db;
        this.audit = audit;
    }

    /** 역할명과 무관하게 권한표를 볼 수 있는 사용자에게 현재 환경의 정책과 버전을 돌려준다. */
    public OperatingChoices read() {
        return guard.read("role-groups:view", actor -> OperatingChoices.read(db));
    }

    /** 변경 사유와 실제 수정 전후 값을 함께 확정한다. 동시 변경·미인가·감사 실패 시 전체가 취소된다. */
    public OperatingChoices save(long revision, Map<String, Object> body) {
        return guard.change(CHANGE, actor -> {
            var input = InputDocument.of(body);
            boolean real = input.flag("realTest");
            boolean own = input.flag("immediateApproval");
            boolean shared = input.flag("sharedRestart");
            boolean all = input.flag("blockNode");
            String reason = input.text("reason", 500);
            if (input.valid() && reason.length() < 2) input.reject("reason", "변경 사유를 입력하세요.");
            input.finish();
            var current = OperatingChoices.read(db);
            RowRevision.require(current.revision(), revision);
            if (current.equals(new OperatingChoices(revision, real, own, shared, all))) {
                throw SafeFailure.rejected("ROLE.UNCHANGED", "바뀐 운영 선택이 없습니다.");
            }
            // 위임받은 권한표 편집자가 자신에게 없는 실행 권한을 환경 선택으로 대신 활성화할 수 없다.
            if (real && !current.realTest()) actor.require("apis:test-real");
            if (own && !current.immediateApproval()) actor.require("transaction-logs:approve");
            if (shared && !current.sharedRestart()) actor.require("adapters:operate");
            if (all != current.blockNode()) actor.require("instances:operate");
            int rows = db.sql("""
                    UPDATE system_setting SET version=version+1, updated_at=clock_timestamp(), updated_by=:actor,
                           safe_value=jsonb_build_object('realTest',:real,'immediateApproval',:own,
                                                         'sharedRestart',:shared,'blockNode',:all)
                     WHERE setting_key=:key AND version=:revision
                    """).param("actor", actor.userId()).param("key", OperatingChoices.KEY).param("revision", revision)
                    .param("real", real).param("own", own).param("shared", shared).param("all", all).update();
            if (rows != 1) throw SafeFailure.conflict();
            audit.record(actor, AuditEntry.of(AuditAction.PERMISSION, "role-groups", null, OperatingChoices.KEY)
                    .reason(reason).summary("환경 운영 선택 변경")
                    .change("realTest", current.realTest(), real).change("immediateApproval", current.immediateApproval(), own)
                    .change("sharedRestart", current.sharedRestart(), shared).change("blockNode", current.blockNode(), all));
            return OperatingChoices.read(db);
        });
    }
}
