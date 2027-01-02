package io.utililabs.jag.logconfig.management;

import io.utililabs.jag.configuration.SettingsTemplate;
import io.utililabs.jag.logconfig.policy.*;
import io.utililabs.jag.logconfig.policy.DatabaseCapture.Capture;
import io.utililabs.jag.logconfig.policy.DatabaseCapture.Mode;
import io.utililabs.jag.logconfig.policy.LogPolicy.Kind;
import io.utililabs.jag.shared.SafeFailure;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 공통 보호·방향별 OFF와 양식 소유권은 같은 탭 및 이관 경계에서도 유지한다. */
class LogPolicyTest {
    @Test void protectionPrecedesDirection() {
        var capture=new DatabaseCapture(Mode.PLAIN,Mode.OFF,Capture.HEADER_BODY,Capture.HEADER);
        var encrypted=capture.effective(Mode.ENCRYPTED);
        assertEquals(Mode.ENCRYPTED,encrypted.requestMode());
        assertEquals(Mode.OFF,encrypted.responseMode());
        assertEquals(Capture.NONE,encrypted.responseCapture());
        var off=capture.effective(Mode.OFF);
        assertEquals(Capture.NONE,off.requestCapture());
        assertEquals(Mode.OFF,off.requestMode());
        assertEquals(Mode.PLAIN,capture.requestMode());
    }

    @Test void formsHaveSeparateIdentityAndSharedPermission() {
        var db=new LogWorkbookTemplate(Kind.DB,null);
        var file=new LogWorkbookTemplate(Kind.FILE,null);
        assertNotEquals(db.workbookId(),file.workbookId());
        assertEquals(db.type().menu(),file.type().menu());
        for (var template:List.of(db,file)) {
            var tab=template.tabs().getFirst();
            var cells=new HashMap<String,String>();
            for (int i=0;i<tab.columns().size();i++) cells.put(tab.columns().get(i).key(),tab.example().get(i));
            var doc=template.assemble(new SettingsTemplate.Row("DATA",2,cells),Map.of());
            assertEquals(tab.example(),template.flatten(tab.example().getFirst(),doc).get("DATA").getFirst());
            cells.put("kind","ENV");
            assertThrows(SafeFailure.class,()->template.assemble(new SettingsTemplate.Row("DATA",2,cells),Map.of()));
        }
    }

    @Test void retentionReductionIncludesLeavingUnlimitedHistory() {
        assertTrue(LogRetentionPreview.shorter(defaults(null,30),defaults(365,30)));
        assertFalse(LogRetentionPreview.shorter(defaults(365,30),defaults(null,30)));
        assertTrue(LogRetentionPreview.shorter(defaults(365,30),defaults(365,7)));
        assertThrows(IllegalArgumentException.class,()->defaults(7,30));
    }

    private static DatabaseDefaults defaults(Integer history,int detail) {
        return new DatabaseDefaults(Mode.PLAIN,Mode.PLAIN,history,detail,65536,"03:00","Asia/Seoul",5,1000,60,70,85);
    }
}
