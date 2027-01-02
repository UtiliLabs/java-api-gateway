package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 예약 취소와 실패 대상 재적용 모두 현재 묶음 전체의 조회·동기화 권한을 요구한다. */
class DeploymentPlanAccessTest {
    @Test void revokedMemberBlocksTheWholeGroup() {
        var permissions=Set.of("deployment-history:view","deployment-history:sync","apis:view","apis:sync");
        var first=change("FIRST");
        var second=change("SECOND");
        var actor=new ManagementActor(UUID.randomUUID(),"operator",UUID.randomUUID(),"TEST",permissions,"job");
        assertTrue(DeploymentPlan.permitted(actor,List.of(first,second)));
        assertFalse(DeploymentPlan.permitted(actor,List.of()));
        for (var right:List.of("apis:view","apis:sync")) {
            var limited=new ManagementActor(actor.userId(),actor.login(),actor.sessionId(),"TEST",permissions,"job",
                    Map.<String,ObjectAccess>of(right,new ObjectAccess(true,Set.of(second.object()))));
            assertTrue(DeploymentPlan.permitted(limited,List.of(first)));
            assertFalse(DeploymentPlan.permitted(limited,List.of(first,second)));
        }
    }

    private static DeploymentPlan.Change change(String code) {
        return new DeploymentPlan.Change(UUID.randomUUID(),UUID.randomUUID(),ConfigurationKind.TRADE,code,code,"apis",true);
    }
}
