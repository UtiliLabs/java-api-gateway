package io.utililabs.jag.shared.excel;

import io.utililabs.jag.shared.SafeFailure;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.streaming.DeferredSXSSFWorkbook;

/** 요청별 읽기 전용 표 생성기다. 임시 파일에 행을 저장하지 않고 완성된 크기 제한 파일만 반환한다. */
public final class ExcelTable {
    private ExcelTable() {}

    /** 서버가 승인한 열 이름과 폭(문자 단위), 값 추출 함수다. null은 빈 칸이다. */
    public record Column<T>(String title, int width, Function<T, ?> value) {}

    /** 외부 문자열을 수식으로 해석하지 않는다. 시간 또는 압축 결과 상한을 넘으면 전체를 거절한다. */
    public static <T> byte[] write(String name, List<Column<T>> columns, List<T> rows, int maxBytes) {
        return workbook(List.of(new SheetData<>(name, columns, rows, 1)), maxBytes);
    }

    /** 첫 행은 필드 키, 편집 시트의 두 번째 행은 한글 표시 이름이다. */
    public record SheetData<T>(String name, List<Column<T>> columns, List<T> rows, int header) {}

    /** 다시 올릴 양식에만 입력 한도를 함께 적용한다. 보고용 엑셀은 별도 출력 한도를 따른다. */
    public static byte[] template(List<SheetData<?>> tabs,int maxBytes,ExcelInput.Limits limits) {
        long cells=0;
        for (var tab:tabs) {
            // 데이터 외에 필드 키·한글 제목·안내 시트도 입력기가 읽는다.
            cells+=(1L+tab.rows().size())*tab.columns().size();
            if (cells>WorkbookInput.CELL_LIMIT)
                throw SafeFailure.rejected("EXCEL.SIZE","양식의 전체 셀 수가 많습니다. 검색 범위를 좁혀 주세요.");
        }
        var bytes=workbook(tabs,Math.min(maxBytes,limits.bytes()));
        try {
            WorkbookInput.checkPackage(bytes,limits.inflated());
            return bytes;
        } catch (SafeFailure limit) {
            throw SafeFailure.rejected("EXCEL.SIZE","편집 양식의 업로드 한도를 넘었습니다. 검색 범위를 좁혀 주세요.");
        } catch (IOException failure) {
            throw SafeFailure.unavailable("EXCEL.WRITE","생성한 엑셀 양식의 크기를 확인할 수 없습니다.");
        }
    }

    /** 여러 시트도 동일한 요청 단위 시간과 출력 제한을 공유한다. */
    public static byte[] workbook(List<SheetData<?>> tabs, int maxBytes) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
        var output = new BoundedOutput(maxBytes);
        try (var book = new DeferredSXSSFWorkbook(32)) {
            for (var tab : tabs) addSheet(book, tab, deadline);
            book.writeAvoidingTempFiles(output);
            return output.toByteArray();
        } catch (IOException failed) {
            throw SafeFailure.unavailable("EXCEL.WRITE", "엑셀 파일을 만들 수 없습니다.");
        }
    }

    private static <T> void addSheet(DeferredSXSSFWorkbook book, SheetData<T> tab, long deadline) {
        var sheet = book.createSheet(tab.name());
        var columns = tab.columns();
        var rows = tab.rows();
        var style = book.createCellStyle();
        var font = book.createFont();
        font.setBold(true);
        style.setFont(font);
        style.setFillForegroundColor(IndexedColors.LIGHT_CORNFLOWER_BLUE.getIndex());
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        sheet.createFreezePane(0, tab.header());
        if (rows.size() >= tab.header()) sheet.setAutoFilter(new CellRangeAddress(tab.header()-1, rows.size(), 0, columns.size()-1));
        for (int i=0; i<columns.size(); i++) sheet.setColumnWidth(i, columns.get(i).width()*256);
        sheet.setRowGenerator(target -> {
            var header = target.createRow(0);
            for (int i=0; i<columns.size(); i++) {
                var cell = header.createCell(i);
                cell.setCellValue(columns.get(i).title());
                cell.setCellStyle(style);
            }
            int n = 0;
            for (var item : rows) {
                if (Thread.currentThread().isInterrupted() || System.nanoTime()-deadline >= 0) throw SafeFailure.limited();
                var row = target.createRow(++n);
                for (int i=0; i<columns.size(); i++) {
                    var value = columns.get(i).value().apply(item);
                    if (value == null) continue;
                    var cell = row.createCell(i);
                    if (n < tab.header()) cell.setCellStyle(style);
                    if (value instanceof Number number) cell.setCellValue(number.doubleValue());
                    else cell.setCellValue(value.toString());
                }
            }
        });
    }

    /** 압축 스트림이 출력 한도를 초과한 뒤 배열이 확장되지 않도록 쓰기 전에 검사한다. */
    private static final class BoundedOutput extends ByteArrayOutputStream {
        private final int limit;
        BoundedOutput(int limit) { this.limit = limit; }
        private void reserve(int size) {
            if (size > limit-count) throw SafeFailure.rejected("EXCEL.SIZE", "파일 크기 제한을 넘었습니다. 검색 범위를 좁혀 주세요.");
        }
        @Override public void write(int value) { reserve(1); super.write(value); }
        @Override public void write(byte[] data, int offset, int length) {
            reserve(length);
            super.write(data, offset, length);
        }
    }
}
