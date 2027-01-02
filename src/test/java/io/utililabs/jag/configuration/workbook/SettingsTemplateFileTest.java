package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.adapter.management.AdapterWorkbookTemplate;
import io.utililabs.jag.apicatalog.TradeWorkbookTemplate;
import io.utililabs.jag.traffic.management.TrafficWorkbookTemplate;
import io.utililabs.jag.policy.validation.management.ValidationWorkbookTemplate;
import io.utililabs.jag.policy.response.management.ResponseWorkbookTemplate;
import io.utililabs.jag.policy.extraction.management.ValueItemWorkbookTemplate;
import io.utililabs.jag.policy.communication.management.CommunicationWorkbookTemplate;
import io.utililabs.jag.policy.assignment.management.AssignmentWorkbookTemplate;
import io.utililabs.jag.notification.rule.management.AlertRuleWorkbookTemplate;
import io.utililabs.jag.logconfig.management.LogWorkbookTemplate;
import io.utililabs.jag.oauth.internal.scope.ScopeWorkbookTemplate;
import io.utililabs.jag.oauth.internal.client.ClientWorkbookTemplate;
import io.utililabs.jag.oauth.internal.policy.PolicyWorkbookTemplate;
import io.utililabs.jag.logconfig.policy.LogPolicy.Kind;
import io.utililabs.jag.configuration.SettingsTemplate;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.excel.ExcelInput;
import java.util.*;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 실제 다운로드와 같은 XLSX 작성기·읽기 경로로 열 안내와 입력 시트의 일치를 대조한다. */
class SettingsTemplateFileTest {
    private final ExcelInput.Limits limits=new ExcelInput.Limits(1024*1024,8*1024*1024,100);
    private final ManagementActor actor=new ManagementActor(UUID.randomUUID(),"tester",UUID.randomUUID(),
            "TEST",Set.of(),"workbook");

    @Test
    void emptyFormsKeepExamplesOutsideEditableRows() {
        var ids=new HashSet<String>();
        // 선택과 DB 조회가 없는 신규 양식이다. 같은 메뉴의 DB·파일 로그도 서로 다른 META를 가져야 한다.
        for (var template:List.<SettingsTemplate<?>>of(
                new TradeWorkbookTemplate(null),new AdapterWorkbookTemplate(null),
                new ScopeWorkbookTemplate(null,null),new ClientWorkbookTemplate(null,null),
                new PolicyWorkbookTemplate(null),new ValueItemWorkbookTemplate(null),
                new ValidationWorkbookTemplate(null),new AssignmentWorkbookTemplate(null),
                new ResponseWorkbookTemplate(null),new CommunicationWorkbookTemplate(null),
                new TrafficWorkbookTemplate(null),new LogWorkbookTemplate(Kind.DB,null),
                new LogWorkbookTemplate(Kind.FILE,null),new AlertRuleWorkbookTemplate(null))) {
            assertTrue(ids.add(template.workbookId()),template.workbookId());
            var file=RelatedSheets.generate(template,false,actor,null,Map.of(),null,limits,limits.bytes(),(_,_)->{});
            var names=template.tabs().stream().map(value -> value.name()).collect(Collectors.toSet());
            names.addAll(Set.of("META","GUIDE"));
            var sheets=ExcelInput.read(file.data(),names,limits);
            assertEquals(CatalogForm.NEW,CatalogForm.kind(sheets,template.workbookId(),actor.environment()));
            for (var tab:template.tabs()) {
                var fields=RelatedSheets.fields(tab,true);
                assertEquals(fields.size(),fields.stream().map(col->col.key()).distinct().count(),template.workbookId());
                var data=sheets.get(tab.name());
                assertEquals(2,data.size());
                assertEquals(RelatedSheets.fields(tab,false).stream().map(value -> value.key()).toList(),data.get(1));
                for (var col:tab.columns())
                    assertTrue(sheets.get("GUIDE").values().stream().anyMatch(line->line.size()>1 &&
                            tab.name().equals(line.getFirst()) && col.key().equals(line.get(1))));
            }
        }
    }

    @Test
    void catalogEditAndCreateUseDifferentHeaders() {
        for (var code:List.of(true,false)) for (var edit:List.of(true,false)) {
            var file=CatalogForm.file(code,edit,"TEST",List.of(),limits.bytes(),limits);
            var parsed=CatalogForm.parse(file,limits,CatalogForm.menu(code),"TEST");
            assertEquals(edit?CatalogForm.EDIT:CatalogForm.NEW,parsed.kind());
            assertEquals(edit?CatalogForm.KEYS.size():CatalogForm.NEW_COLUMNS,parsed.rows().get(1).size());
        }
    }
}
