package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationProblem;
import io.utililabs.jag.shared.FieldFailure;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 같은 업무 코드라도 양식 외부 객체의 실패를 엉뚱한 입력 행으로 연결하지 않는다. */
class WorkbookIssuesTest {
    @Test void preserveOnlyConfirmedLocations() {
        var rows=new WorkbookRows();
        rows.inputs.add(new ConfigurationBatch.Input(ConfigurationKind.ADAPTER,"AD-01",1,"{}"));
        rows.locations.put("AD-01",14);
        rows.problem(new ConfigurationProblem(ConfigurationKind.TRADE,"AD-01","외부 거래 정보"));
        rows.problem(new ConfigurationProblem(ConfigurationKind.TRADE,"TR-02","다른 거래 정보"));
        rows.problem(new FieldFailure("items[0].enabled","AD-01","사용 여부를 확인하세요."));
        assertEquals(2,rows.issues.size());
        var external=rows.issues.getFirst();
        assertEquals(0,external.row());
        assertFalse(external.cause().contains("거래 정보"));
        var cell=rows.issues.getLast();
        assertEquals(14,cell.row());
        assertEquals("사용 여부",cell.column());
        assertEquals("사용 여부를 확인하세요.",cell.cause());
    }
}
