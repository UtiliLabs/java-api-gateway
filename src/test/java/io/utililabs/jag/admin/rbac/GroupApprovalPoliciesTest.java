package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.configuration.ActionApproval;
import io.utililabs.jag.configuration.ApprovalScopeRules;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.SQLException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 같은 사용자가 유일한 승인자인 설치에서 본인 승인 가능 여부와 일반 결재 경로를 구분한다. */
class GroupApprovalPoliciesTest {
    @Test void instantButtonRequiresRealApprover() throws SQLException {
        try (var pg=new PostgresInstallation()) {
            pg.install(false,false,()->{});
            var db=pg.owner();
            var role=db.sql("SELECT role_id FROM admin_role WHERE environment='TEST' AND role_code='ADMIN'")
                    .query(UUID.class).single();
            var user=db.sql("SELECT user_id FROM admin_user WHERE login_id='admin'").query(UUID.class).single();
            var actor=new ManagementActor(user,"admin",UUID.randomUUID(),"TEST",
                    Set.of("apis:edit","apis:approve"),"policy");
            // 무제한 대상 신규 등록과 기존 객체에서 단건·묶음 판정이 일치해야 한다.
            var rules=new ApprovalScopeRules(db,actor);
            var object=UUID.randomUUID();
            assertEquals(ActionApproval.resolve(db,actor,"apis:edit",null),rules.resolve("apis:edit",null));
            assertEquals(ActionApproval.resolve(db,actor,"apis:edit",object),rules.resolve("apis:edit",object));
            assertEquals(new ActionApproval(true,false),rules.resolve("apis:status",object));
            // 적용자가 전체 권한자여도 원 작성자의 범위 밖에서는 즉시 승인을 인정하지 않는다.
            var author=new ApprovalScopeRules(db,"TEST",user,Map.<String,ObjectAccess>of(
                    "apis:edit",new ObjectAccess(true,Set.of()),
                    "apis:approve",new ObjectAccess(false,Set.of(object))));
            assertEquals(rules.resolve("apis:edit",object),author.resolve("apis:edit",object));
            assertFalse(author.resolve("apis:edit",UUID.randomUUID()).instant());
            assertFalse(author.resolve("apis:edit",null).instant());
            var policies=new GroupApprovalPolicies(db);
            assertThrows(SafeFailure.class,()->policies.change(actor,role,"ADMIN",rule(false)));
            var saved=policies.change(actor,role,"ADMIN",rule(true));
            assertTrue(saved.after().instant());
            assertFalse(saved.after().inherited());
            db.sql("DELETE FROM admin_role_permission WHERE role_id=:role AND action_code='apis:approve'")
                    .param("role",role).update();
            var reset=new java.util.HashMap<>(rule(true));
            reset.put("inherited",true);
            assertThrows(SafeFailure.class,()->policies.change(actor,role,"ADMIN",reset));
        }
    }

    private static Map<String,Object> rule(boolean instant) {
        return Map.of("action","apis:edit","required",true,"instant",instant,"inherited",false,"reason","승인 경로 확인");
    }
}
