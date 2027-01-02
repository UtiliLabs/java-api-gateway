package io.utililabs.jag.notification.channel;

import io.utililabs.jag.shared.*;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 콘솔 알림은 불변 계정 ID로 전달한다. 로그인 이름을 재사용해도 기존 수신자로 대체되지 않는다. */
public final class AlertMembers {
    private final JdbcClient db;
    private final ManagementGuard guard;

    /** 개인정보와 메일 주소를 읽지 않고 권한 내 로그인 ID만 노출한다. */
    public AlertMembers(JdbcClient db,ManagementGuard guard) {
        this.db=db;
        this.guard=guard;
    }

    /** 검색 가능한 수신자다. */
    public record Member(UUID id,String login,boolean enabled) {}

    /** 수신자 선택도 계정 조회 권한과 알림 편집 권한이 모두 필요하다. */
    public List<Member> search(String keyword) {
        if (keyword.length()>64) throw SafeFailure.invalid("keyword","로그인 ID를 확인하세요.");
        return guard.readScoped("notifications:edit",actor->{
            var scope=actor.scope("admin-accounts:view");
            if (!scope.present()) throw SafeFailure.forbidden();
            var sql="SELECT user_id,login_id FROM admin_user WHERE enabled AND state='ACTIVE' "+
                    "AND strpos(login_id,lower(:keyword))>0";
            if (!scope.exceptions().isEmpty()) sql+=scope.all()?" AND NOT (user_id=ANY(:ids))":" AND user_id=ANY(:ids)";
            var stmt=db.sql(sql+" ORDER BY login_id LIMIT :limit").param("keyword",keyword.strip()).param("limit",ListQuery.MAX_SIZE);
            if (!scope.exceptions().isEmpty()) stmt=stmt.param("ids",scope.exceptions().toArray(UUID[]::new));
            return stmt.query((row,_)->new Member(row.getObject(1,UUID.class),row.getString(2),true)).list();
        });
    }

    /** 기존 수신자가 중지된 경우에는 제거할 수 있도록 보여 주되 새로 선택할 수 없다. */
    public List<Member> resolve(ManagementActor actor,List<UUID> ids,boolean requireActive) {
        if (ids.isEmpty()) return List.of();
        for (var id:ids) actor.requireObject("admin-accounts:view",id);
        var members=db.sql("""
                SELECT user_id,login_id,enabled AND state='ACTIVE' FROM admin_user
                 WHERE user_id IN (:ids) ORDER BY login_id
                """).param("ids",ids).query((row,_)->new Member(row.getObject(1,UUID.class),
                        row.getString(2),row.getBoolean(3))).list();
        if (requireActive && (members.size()!=ids.size() || members.stream().anyMatch(member->!member.enabled())))
            throw SafeFailure.invalid("members","사용 중인 수신 계정을 선택하세요.");
        // 조회 중 삭제된 계정도 명시적으로 제거할 때까지 보존한다. 같은 로그인 이름을 재사용해도 연결하지 않는다.
        var byId=new HashMap<UUID,Member>();
        for (var member:members) byId.put(member.id(),member);
        return ids.stream().map(id->byId.getOrDefault(id,new Member(id,"삭제된 계정 ("+id+")",false))).toList();
    }
}
