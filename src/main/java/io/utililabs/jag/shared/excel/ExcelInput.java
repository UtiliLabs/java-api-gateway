package io.utililabs.jag.shared.excel;

import static io.utililabs.jag.shared.excel.WorkbookInput.invalid;
import io.utililabs.jag.shared.SafeFailure;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import org.apache.poi.openxml4j.opc.OPCPackage;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.xssf.eventusermodel.XSSFReader;
import org.apache.poi.xssf.model.SharedStrings;

/** 요청별 XLSX 해석기다. 시트 한 개라도 거절하면 결과를 내지 않는다. 저장과 권한 검사는 업무 서비스에서 담당한다. */
public final class ExcelInput {
    private ExcelInput() {}

    /** 입력·해제 크기는 바이트, 데이터 행은 시트별 두 머리글을 뺀 상한이다. */
    public record Limits(int bytes, int inflated, int rows) {
        /** 상한을 누락한 호출이나 승인 범위를 벗어난 설정은 허용하지 않는다. */
        public Limits {
            if (bytes < 1 || bytes > 5*1024*1024 || inflated < 1 || inflated > 32*1024*1024 || rows < 1 || rows > 5000)
                throw invalid("엑셀 제한 공통 코드를 확인하세요.");
        }
    }

    /** 서버 양식에서 지정한 시트만 허용한다. 행 번호는 엑셀에서 보이는 1부터 시작하며 빈 행을 만들어 채우지 않는다. */
    public static Map<String, Map<Integer, List<String>>> read(byte[] data, Set<String> expected, Limits limits) {
        if (data == null || data.length == 0 || data.length > limits.bytes()) throw invalid("파일 크기를 확인하세요.");
        var result = new LinkedHashMap<String, Map<Integer, List<String>>>();
        var budget = new Budget(limits.inflated());
        try {
            WorkbookInput.check(data, limits.inflated());
            var pkg = OPCPackage.open(new ByteArrayInputStream(data));
            try {
                var reader = new XSSFReader(pkg);
                reader.setUseReadOnlySharedStringsTable(true);
                var strings = reader.getSharedStringsTable();
                var sheets = reader.getSheetIterator();
                while (sheets.hasNext()) {
                    try (var stream = sheets.next()) {
                        String name = sheets.getSheetName();
                        if (!expected.contains(name) || result.containsKey(name)) throw invalid("시트 이름과 중복을 확인하세요.");
                        int last = Set.of("META","GUIDE").contains(name) ? 5002 : limits.rows()+2;
                        result.put(name, sheet(stream, name, strings, last, budget));
                    }
                }
                if (!result.keySet().equals(expected)) throw invalid("필수 시트가 누락되었습니다.");
                return Map.copyOf(result);
            } finally {
                // 입력 패키지를 다시 저장하지 않고 닫는다.
                pkg.revert();
            }
        } catch (SafeFailure failure) {
            throw failure;
        } catch (Exception malformed) {
            throw invalid("XLSX를 읽을 수 없습니다. 원본 양식과 파일 손상 여부를 확인하세요.");
        }
    }

    /** 희소 셀과 공유 문자열을 여러 시트가 반복 참조해도 문서 전체 상한을 지킨다. */
    private static final class Budget {
        int slots = WorkbookInput.CELL_LIMIT;
        int characters;
        Budget(int characters) { this.characters = characters; }
    }

    private static Map<Integer, List<String>> sheet(InputStream stream, String name, SharedStrings strings, int last, Budget budget)
            throws XMLStreamException {
        var xml = WorkbookInput.factory().createXMLStreamReader(stream, "UTF-8");
        var rows = new LinkedHashMap<Integer,List<String>>();
        int number = 0;
        ArrayList<String> row = null;
        CellReference cell = null;
        String type = null;
        var value = new StringBuilder();
        try {
            while (xml.hasNext()) {
                int event = xml.next();
                if (event != XMLStreamConstants.START_ELEMENT && event != XMLStreamConstants.END_ELEMENT) continue;
                String tag = xml.getLocalName();
                if (event == XMLStreamConstants.START_ELEMENT) {
                    switch (tag) {
                        case "row" -> {
                            int next = Integer.parseInt(xml.getAttributeValue(null,"r"));
                            if (row != null || next <= number || next > last) throw invalid(name + " 시트의 행 번호와 상한을 확인하세요.");
                            number = next;
                            row = new ArrayList<>();
                        }
                        case "c" -> {
                            if (row == null || cell != null) throw invalid("셀 구조가 올바르지 않습니다.");
                            String ref = xml.getAttributeValue(null,"r");
                            if (ref == null || !ref.matches("[A-Z]{1,3}[1-9][0-9]{0,3}")) throw invalid("셀 주소가 올바르지 않습니다.");
                            cell = new CellReference(ref);
                            if (cell.getRow() != number-1 || cell.getCol() < row.size() || cell.getCol() >= 256)
                                throw invalid(name + "!" + ref + " 셀 위치를 확인하세요.");
                            type = xml.getAttributeValue(null,"t");
                            value.setLength(0);
                        }
                        case "f" -> throw invalid(name + "!" + (cell == null ? number : cell.formatAsString()) + " 수식을 값으로 바꾸세요.");
                        case "v", "t" -> {
                            if (cell != null) {
                                value.append(xml.getElementText());
                                if (value.length() > 32767) throw invalid("셀 내용이 너무 깁니다.");
                            }
                        }
                        default -> { }
                    }
                } else if ("c".equals(tag)) {
                    if (cell == null || row == null) throw invalid("셀과 행 위치를 확인하세요.");
                    String text = value.toString();
                    if ("s".equals(type)) text = strings.getItemAt(Integer.parseInt(text)).getString();
                    if ("e".equals(type) || text.length() > 32767)
                        throw invalid(name + "!" + cell.formatAsString() + " 셀 값을 확인하세요.");
                    while (row.size() < cell.getCol()) row.add("");
                    budget.characters -= text.length();
                    if (budget.characters < 0) throw invalid("반복된 문자열을 포함한 전체 내용이 너무 큽니다.");
                    row.add(text);
                    cell = null;
                } else if ("row".equals(tag)) {
                    if (row == null) throw invalid("시트의 행 위치를 확인하세요.");
                    budget.slots -= row.size();
                    if (budget.slots < 0 || cell != null) throw invalid("시트의 열 수와 빈 셀을 확인하세요.");
                    rows.put(number, List.copyOf(row));
                    row = null;
                }
            }
            return java.util.Collections.unmodifiableMap(rows);
        } finally {
            xml.close();
        }
    }
}
