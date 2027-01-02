package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.catalog.CatalogRow;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.excel.ExcelInput;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 실제 생성한 양식을 다시 읽어 시트와 보호 열, 환경과 메뉴 경계를 확인한다. */
class CatalogFormTest {
    private static final ExcelInput.Limits LIMITS = new ExcelInput.Limits(1048576,4194304,10);

    @Test
    void refuseFormExceedingInflatedUploadLimit() {
        var small=new ExcelInput.Limits(LIMITS.bytes(),128,LIMITS.rows());
        assertThrows(SafeFailure.class,()->CatalogForm.file(false,false,"DEV",List.of(),LIMITS.bytes(),small));
    }

    @Test
    void newFormCannotCrossMenuOrEnvironment() {
        var file = CatalogForm.file(false,false,"DEV",List.of(),LIMITS.bytes(),LIMITS);
        var data = CatalogForm.parse(file,LIMITS,"common-messages","DEV");
        assertEquals("NEW", data.kind());
        assertEquals(5, data.rows().get(1).size());
        assertThrows(SafeFailure.class, () -> CatalogForm.parse(file,LIMITS,"common-codes","DEV"));
        assertThrows(SafeFailure.class, () -> CatalogForm.parse(file,LIMITS,"common-messages","PROD"));
    }

    @Test
    void editKeepsKoreanMultilineTextAndVersion() {
        var item = new CatalogRow("BIZ_T.A","BIZ_T","업무","한글","=원문\n다음 줄",true,false,1,
                List.of(),0,null,true,8,null,null,null,null,null,null,UUID.randomUUID(),true,true);
        var file = CatalogForm.file(true,true,"DEV",List.<CatalogRow>of(item),LIMITS.bytes(),LIMITS);
        var data = CatalogForm.parse(file,LIMITS,"common-codes","DEV");
        assertEquals("EDIT", data.kind());
        assertEquals(List.of("BIZ_T.A","BIZ_T","한글","=원문\n다음 줄","사용","8",item.object()+".BIZ_T.A",""),data.rows().get(3));
    }
}
