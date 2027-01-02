package io.utililabs.jag.shared.excel;

import static org.junit.jupiter.api.Assertions.*;
import io.utililabs.jag.shared.SafeFailure;
import java.io.ByteArrayInputStream;
import java.util.List;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

/** 공통 XLSX 출력의 행 창 경계·필터·문자열과 수치 형식·출력 제한을 실제로 다시 읽는다. */
class ExcelTableTest {
    @Test
    void worksheetPreservesTypesAndRejectsTruncation() throws Exception {
        var columns = List.<ExcelTable.Column<String>>of(new ExcelTable.Column<String>("표시 내용", 42, s -> s),
                              new ExcelTable.Column<String>("참조 수", 14, text -> text.length()));
        var rows = java.util.Collections.nCopies(65, "=1+1 한글");
        var file = ExcelTable.write("공통 코드", columns, rows, 1024*1024);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(file))) {
            var sheet = book.getSheet("공통 코드");
            assertEquals(66, sheet.getPhysicalNumberOfRows());
            assertTrue(sheet.getPaneInformation().isFreezePane());
            assertEquals("A1:B66", sheet.getCTWorksheet().getAutoFilter().getRef());
            var last = sheet.getRow(65);
            assertEquals(CellType.STRING, last.getCell(0).getCellType());
            assertEquals(rows.getLast(), last.getCell(0).getStringCellValue());
            assertEquals(CellType.NUMERIC, last.getCell(1).getCellType());
        }
        var limits = new ExcelInput.Limits(1024*1024, 4*1024*1024, 100);
        var read = ExcelInput.read(file, java.util.Set.of("공통 코드"), limits);
        assertEquals(rows.getLast(), read.get("공통 코드").get(66).getFirst());
        assertThrows(SafeFailure.class, () -> ExcelInput.read(file, java.util.Set.of("다른 양식"), limits));
        assertThrows(SafeFailure.class, () -> ExcelInput.read(file, java.util.Set.of("공통 코드"),
                new ExcelInput.Limits(1024*1024, 4*1024*1024, 10)));
        assertThrows(SafeFailure.class, () -> ExcelTable.write("공통 코드", columns, rows, 512));
    }
}
