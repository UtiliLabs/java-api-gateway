package io.utililabs.jag.policy.assignment;

import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.policy.assignment.management.AssignmentWorkbookTemplate;
import io.utililabs.jag.shared.SafeFailure;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 편집 양식의 열 순서와 문자열 보존, 출처별 상호 배타 검사를 확인한다. */
class AssignmentWorkbookTest {
    private final AssignmentWorkbookTemplate form=new AssignmentWorkbookTemplate(null);
    private final Row parent=new Row("DATA",3,Map.of("id","FWD-COM-001","name","기관 코드",
            "direction","REQUEST","base","SAFE","enabled","사용"));

    private Row rule(String source,String value) {
        return new Row("RULE",3,Map.of("order","1","target","HEADER","selector","X-Branch",
                "operation","SET","action","ADD","source",source,"fixed",value,"conflict","KEEP"));
    }

    @Test void preservesFixedCodeThroughTemplate() {
        var doc=form.assemble(parent,Map.of("RULE",List.of(rule("FIXED","0012"))));
        var sheet=form.tabs().stream().filter(tab->tab.name().equals("RULE")).findFirst().orElseThrow();
        var exported=form.flatten("FWD-COM-001",doc).get(sheet.name()).getFirst();
        assertEquals(sheet.columns().size(),exported.size());
        var cells=new HashMap<String,String>();
        for (int i=0;i<exported.size();i++) cells.put(sheet.columns().get(i).key(),exported.get(i));
        assertEquals("0012",cells.get("fixed"));
        assertEquals("SET",cells.get("operation"));
        assertFalse(cells.containsKey("action"));
        cells.put("action","UPDATE");
        assertEquals(doc,form.assemble(parent,Map.of("RULE",List.<Row>of(new Row("RULE",3,cells)))));
    }

    @Test void rejectsMissingOrStaleFixedCell() {
        assertThrows(SafeFailure.class,()->form.assemble(parent,Map.of("RULE",List.of(rule("FIXED","")))));
        assertThrows(SafeFailure.class,()->form.assemble(parent,Map.of("RULE",List.of(rule("GID","0012")))));
    }
}
