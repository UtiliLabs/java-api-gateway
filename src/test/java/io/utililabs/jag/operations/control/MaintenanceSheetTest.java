package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 서비스 통제의 엑셀 입력은 점검 내용만 만들고 예약이나 긴급 실행은 포함하지 않는다. */
class MaintenanceSheetTest {
    private final ManagementActor actor=new ManagementActor(UUID.randomUUID(),"tester",UUID.randomUUID(),
            "TEST",Set.of("service-controls:view","service-controls:edit"),"maintenance");
    private final MaintenanceSheet sheet=new MaintenanceSheet(ConfigurationSnapshot.EMPTY,actor);
    private final Row plan=new Row("DATA",3,Map.of("id","PLAN-01","kind","ALL","start","2030-01-01 01:00",
            "end","2030-01-01 02:00","zone","ASIA_SEOUL","reason","정기 점검","mode","DEFAULT"));

    @Test void allHasNoTargetOrExecutionFields() {
        var draft=sheet.assemble(plan,Map.of());
        var cells=sheet.flatten("PLAN-01",draft);
        assertEquals(List.of("PLAN-01","ALL","2030-01-01 01:00","2030-01-01 02:00","ASIA_SEOUL","정기 점검",
                "DEFAULT","","","",""),cells.get("DATA").getFirst());
        assertTrue(cells.get("TARGET_REF").isEmpty());
        var target=new Row("TARGET_REF",3,Map.of("id","PLAN-01","object","TRX-COM-0001"));
        assertThrows(SafeFailure.class,()->sheet.assemble(plan,Map.of("TARGET_REF",List.<Row>of(target))));
    }
}
