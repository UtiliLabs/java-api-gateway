package io.utililabs.jag.admin.guard;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.ScheduledManagementAccess;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 예약 실행 때 관리 계정·그룹 변경과 같은 잠금 순서로 현재 자격을 검사한다. */
final class ScheduledAdminAccess implements ScheduledManagementAccess {
    private final JdbcClient db;
    private final AdminAccessQuery access;
    private final AdminSessionService sessions;
    private final String environment;

    ScheduledAdminAccess(JdbcClient db,AdminAccessQuery access,AdminSessionService sessions,String environment) {
        this.db=db;
        this.access=access;
        this.sessions=sessions;
        this.environment=environment;
    }

    @Override
    public ManagementActor resolve(UUID owner,String scope,UUID job) {
        if (!environment.equals(scope) || owner==null) throw SafeFailure.forbidden();
        // 계정·권한 정책 변경과 직렬화한다. 동시 예약 실행 간에는 공유할 수 있다.
        db.sql("SELECT pg_advisory_xact_lock_shared(hashtextextended('jag.admin.authority',0))")
                .query((_,_)->true).single();
        var user=JdbcRows.required(db.sql("""
                SELECT login_id,mfa_enabled FROM admin_user
                 WHERE user_id=:id AND enabled AND state='ACTIVE' AND password_hash IS NOT NULL
                   AND (locked_until IS NULL OR locked_until<=clock_timestamp())
                   AND (password_expires_at IS NULL OR password_expires_at>clock_timestamp())
                   AND NOT mfa_reenroll FOR SHARE
                """).param("id",owner).query((r,_)->new Account(r.getString(1),r.getBoolean(2)))
                .optional(), SafeFailure::forbidden);
        if (!user.enrolled() && !sessions.allowsPasswordOnly(owner)) throw SafeFailure.forbidden();
        return new ManagementActor(owner,user.login(),null,environment,access.usable(owner),job.toString(),access.objectScopes(owner));
    }

    private record Account(String login,boolean enrolled) {}
}
