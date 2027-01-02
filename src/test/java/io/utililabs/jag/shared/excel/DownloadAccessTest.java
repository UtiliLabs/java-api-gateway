package io.utililabs.jag.shared.excel;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** 원 메뉴 접근이 유지되어도 관련 대상 권한이나 세션을 바꾼 뒤 이전 파일을 받을 수 없다. */
class DownloadAccessTest {
    @Test
    void verifyRelatedScopesAndLogin() {
        var user=UUID.randomUUID();
        var session=UUID.randomUUID();
        var keys=Set.of("apis:view","apis:export");
        var scope=Map.<String,ObjectAccess>of("adapters:view",new ObjectAccess(false,Set.of(UUID.randomUUID())));
        var actor=new ManagementActor(user,"reader",session,"TEST",keys,"request",scope);
        var access=new DownloadAccess(actor);
        access.verify(new ManagementActor(user,"reader",session,"TEST",keys,"audit",scope));
        assertThrows(SafeFailure.class,()->access.verify(
                new ManagementActor(user,"reader",session,"TEST",keys,"audit")));
        assertThrows(SafeFailure.class,()->access.verify(
                new ManagementActor(user,"reader",UUID.randomUUID(),"TEST",keys,"audit",scope)));
        assertThrows(SafeFailure.class,()->access.verify(
                new ManagementActor(user,"reader",session,"TEST",Set.of("apis:view"),"audit",scope)));
    }
}
