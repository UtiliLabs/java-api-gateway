package io.utililabs.jag.admin.identity.account;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import io.utililabs.jag.admin.identity.account.AccountSetupLinks.Delivery;
import io.utililabs.jag.admin.identity.account.AdminAccountService.Stored;
import io.utililabs.jag.admin.identity.mfa.AdminMfaService;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection.Field;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 계정 조치를 실행한다. 조치하는 관리자의 비밀번호와 사유를 확인하고, 화면이 본 상태가 그대로일 때만 저장한다.
 * 로그인을 막거나 인증 수단을 바꾸는 조치는 보안 세대를 올려 모든 인스턴스의 세션을 함께 끝낸다.
 */
public final class AdminAccountActionService {
    private static final String MENU = "admin-accounts";
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final PersonalDataProtection personal;
    private final AdminMfaService mfa;
    private final AdminSessionService sessions;
    private final AdminAccountAuthority authority;
    private final AdministrationAudit audit;
    private final AccountSetupLinks links;
    private final String environment;

    AdminAccountActionService(ManagementGuard guard, JdbcClient db, PersonalDataProtection personal, AdminMfaService mfa,
                              AdminSessionService sessions, AdminAccountAuthority authority, AdministrationAudit audit,
                              AccountSetupLinks links, String environment) {
        this.guard = guard;
        this.db = db;
        this.personal = personal;
        this.mfa = mfa;
        this.sessions = sessions;
        this.authority = authority;
        this.audit = audit;
        this.links = links;
        this.environment = environment;
    }

    /** 조치를 실행하고 화면이 안내할 사실만 돌려준다. 입력한 비밀번호 배열은 지운다. */
    public Outcome act(String login, AdminAccountAction action, long revision, char[] password, Map<String, Object> body) {
        record Done(Outcome outcome, String email, String token, boolean direct) {
            @Override
            public String toString() {
                return "Done[protected]";
            }
        }
        var done = guard.<Done>confirmed(action.permission(), password, actor -> {
            var input = InputDocument.of(body);
            String reason = input.note("reason", 500);
            var fields = action == AdminAccountAction.REVEAL ? revealFields(input) : List.<String>of();
            input.finish();
            var stored = AdminAccountService.lock(db, login, environment);
            RowRevision.require(stored.revision(), revision);
            if (!authority.covers(actor, stored.id())) {
                throw SafeFailure.forbidden("ACCOUNT.BEYOND", AdminAccountAuthority.BEYOND);
            }
            String blocked = blocked(actor, action, stored);
            if (blocked != null) {
                throw SafeFailure.rejected("ACCOUNT.STATE", blocked);
            }
            boolean direct = false;
            String email = null;
            String token = null;
            Map<String, String> revealed = Map.of();
            int ended = 0;
            switch (action) {
                case UNLOCK -> change(actor, stored, "failed_count = 0, locked_until = NULL");
                case PASSWORD_RESET -> {
                    direct = links.check();
                    email = direct ? null : open(stored, Field.EMAIL, "email");
                    if (!direct && email == null) {
                        throw SafeFailure.rejected("ACCOUNT.EMAIL", "등록된 이메일이 없어 설정 링크를 보낼 수 없습니다. 이메일을 먼저 등록하세요.");
                    }
                    change(actor, stored, """
                            password_hash = NULL, password_expires_at = CURRENT_TIMESTAMP, failed_count = 0, locked_until = NULL,
                            auth_epoch = auth_epoch + 1
                            """);
                    ended = sessions.revokeAll(stored.id());
                    token = sessions.issueSetup(stored.id());
                }
                case MFA_RESET -> {
                    mfa.reset(stored.id());
                    change(actor, stored, "auth_epoch = auth_epoch + 1");
                    ended = sessions.revokeAll(stored.id());
                }
                case SESSION_REVOKE -> ended = sessions.revokeLogins(stored.id());
                case DISABLE -> {
                    change(actor, stored, "enabled = false, auth_epoch = auth_epoch + 1");
                    ended = sessions.revokeAll(stored.id());
                }
                case ENABLE -> change(actor, stored, "enabled = true");
                case RETIRE -> retire(actor, stored);
                case REVEAL -> revealed = reveal(stored, fields);
            }
            // 원문은 응답에만 담고 감사에는 허용 목록을 통과한 항목 ID만 남긴다.
            String summary = direct ? "비밀번호 초기화 및 설정 링크 직접 전달 발급" : action.title();
            if (!fields.isEmpty()) summary += " (" + String.join(", ", fields) + ")";
            audit.record(actor, AuditEntry.of(action.audit(), MENU, stored.id(), login).summary(summary).reason(reason));
            return new Done(new Outcome(login, ended, null, revealed), email, token, direct);
        });
        if (done.token() == null) {
            return done.outcome();
        }
        var sent = links.deliver(login, done.email(), done.token(), done.direct());
        return new Outcome(login, done.outcome().sessions(), sent, Map.of());
    }

    /** 지금 상태에서 할 수 없는 이유다. 할 수 있으면 null이다. */
    private String blocked(ManagementActor actor, AdminAccountAction action, Stored stored) {
        boolean self = stored.id().equals(actor.userId());
        return switch (action) {
            case UNLOCK -> stored.locked() ? null : "잠긴 계정이 아닙니다.";
            case PASSWORD_RESET, MFA_RESET -> self ? "본인 계정은 [내 계정]에서 변경합니다."
                    : stored.enabled() ? null : "사용 중지된 계정입니다.";
            case SESSION_REVOKE -> self ? "본인 세션은 [내 계정]에서 관리합니다."
                    : sessions.live(stored.id()).isEmpty() ? "로그인 중인 세션이 없습니다." : null;
            case DISABLE -> self ? "본인 계정은 중지할 수 없습니다."
                    : !stored.enabled() ? "이미 사용 중지된 계정입니다."
                    : authority.lastAdministrator(stored.id()) ? "마지막 시스템 관리자는 중지할 수 없습니다." : null;
            case ENABLE -> stored.enabled() ? "사용 중인 계정입니다." : null;
            case RETIRE -> self || authority.lastAdministrator(stored.id()) ? "본인·마지막 시스템 관리자 계정은 삭제할 수 없습니다."
                    : stored.enabled() ? "먼저 [사용 중지]한 계정만 삭제할 수 있습니다." : null;
            case REVEAL -> self ? "본인 정보는 상세에 그대로 표시됩니다." : null;
        };
    }

    /** assignments는 이 클래스의 고정된 SQL 조각만 받는다. */
    private void change(ManagementActor actor, Stored stored, String assignments) {
        db.sql("UPDATE admin_user SET " + assignments + ", updated_by = :actor, updated_at = " + RowRevision.TOUCHED
                        + " WHERE user_id = :id")
                .param("actor", actor.userId()).param("id", stored.id()).update();
    }

    /**
     * 로그인 ID를 다시 쓰지 못하게 행은 남기고 쓸 수 없는 상태로 바꾼다. 이력에 보일 이름만 남기고 연락처·사번·인증 수단은
     * 지운다. 같은 사람이 돌아오면 같은 사번으로 새 계정을 만들 수 있다.
     */
    private void retire(ManagementActor actor, Stored stored) {
        mfa.reset(stored.id());
        change(actor, stored, """
                state = 'RETIRED', enabled = false, password_hash = NULL, auth_epoch = auth_epoch + 1,
                employee_no_enc = NULL, employee_no_bidx = NULL, email_enc = NULL, email_bidx = NULL,
                phone_enc = NULL, phone_bidx = NULL
                """);
        db.sql("DELETE FROM admin_user_role WHERE user_id = :id").param("id", stored.id()).update();
        sessions.revokeAll(stored.id());
    }

    /** 빈 선택과 알 수 없는 항목을 거부한다. 입력값은 SQL 열 이름으로 사용하지 않는다. */
    static List<String> revealFields(InputDocument input) {
        var fields = input.texts("fields", 3, 10);
        if (fields.isEmpty() || !List.of("employeeNo", "email", "phone").containsAll(fields)) {
            input.reject("fields", "조회할 개인정보 항목을 선택하세요.");
        }
        return fields;
    }

    private Map<String, String> reveal(Stored stored, List<String> fields) {
        var values = new LinkedHashMap<String, String>();
        if (fields.contains("email")) values.put("email", open(stored, Field.EMAIL, "email"));
        if (fields.contains("phone")) values.put("phone", open(stored, Field.PHONE, "phone"));
        if (fields.contains("employeeNo")) values.put("employeeNo", open(stored, Field.EMPLOYEE_NO, "employee_no"));
        return values;
    }

    /** column은 이 클래스의 고정된 열 이름만 받는다. */
    private String open(Stored stored, Field field, String column) {
        UUID id = stored.id();
        return db.sql("SELECT " + column + "_enc FROM admin_user WHERE user_id = :id").param("id", id)
                .query((r, _) -> Optional.ofNullable(personal.open(field, id, r.getBytes(1)))).single().orElse(null);
    }

    /**
     * 조치 결과다.
     *
     * @param sessions 끝낸 로그인 세션 수
     * @param delivery 설정 링크를 보냈을 때의 결과. 아니면 null이다
     * @param revealed 개인정보 조회 조치에서만 채운다. 등록하지 않은 항목은 null이다
     */
    public record Outcome(String login, int sessions, Delivery delivery, Map<String, String> revealed) {
        /** 연 개인정보를 진단 출력에 남기지 않는다. */
        @Override
        public String toString() {
            return "Outcome[" + login + "]";
        }
    }
}
