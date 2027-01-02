package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.catalog.CatalogRow;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.excel.ExcelInput;
import io.utililabs.jag.shared.excel.ExcelTable;
import java.util.*;
import java.util.stream.IntStream;

/** 생성과 검증 양쪽에서 같은 시트 순서와 보호 열을 사용한다. */
final class CatalogForm {
    static final String VERSION = "UI48-3";
    static final int NEW_COLUMNS = 5;
    static final String EDIT = "EDIT";
    static final String NEW = "NEW";
    static final List<String> KEYS = List.of("id","group","name","text","enabled","revision","rowKey","clear");
    static final List<String> LABELS = List.of("식별 코드 *","그룹 *","이름 *","표시 내용","사용 여부","기준 revision","행 키 (유지)","CLEAR (비울 필드)");
    private static final List<Integer> WIDTHS = List.of(41,32,36,78,15,19,64,24);
    private CatalogForm() {}

    static String title(boolean code) { return code ? "공통 코드 관리" : "공통 메시지 관리"; }
    static String menu(boolean code) { return code ? "common-codes" : "common-messages"; }

    static ExcelTable.SheetData<List<String>> tab(String name, List<String> keys, List<Integer> widths,
                                                  List<List<String>> rows, int header) {
        var columns = IntStream.range(0,keys.size()).<ExcelTable.Column<List<String>>>mapToObj(i ->
                new ExcelTable.Column<List<String>>(keys.get(i),widths.get(i),row -> row.get(i))).toList();
        return new ExcelTable.SheetData<>(name, columns, rows, header);
    }

    static byte[] file(boolean code, boolean edit, String env, List<CatalogRow> rows, int bytes,ExcelInput.Limits limits) {
        int size = edit ? KEYS.size() : NEW_COLUMNS;
        var data = new ArrayList<List<String>>();
        data.add(LABELS.subList(0,size));
        for (var row : rows) {
            data.add(List.of(row.id(),row.group(),row.name(),Objects.toString(row.text(),""),
                    row.enabled() ? "사용" : "미사용",Long.toString(row.revision()),row.object()+"."+row.id(),""));
        }
        var meta = List.of(List.of("menu",menu(code)),List.of("menuTitle",title(code)),
                List.of("kind",edit ? EDIT : NEW),List.of("environment",env),List.of("formVersion",VERSION),
                List.of("objects",String.valueOf(rows.size())));
        var guide = List.of(
                List.of("입력 위치","DATA 시트 3행부터 작성하세요. 첫 두 행을 유지하세요."),
                List.of("작성 예시",code?"BIZ_ORDER.OPEN / BIZ_ORDER / 주문 접수 / 처리 대기 중 / 사용":"CUSTOM.SAVED / CUSTOM / 저장 안내 / 저장했습니다. / 사용"),
                List.of("입력 형식","id·group·name·text·enabled는 문자입니다. 예시는 식별 코드, 그룹, 이름, 표시 내용, 사용 여부 순서입니다."),
                List.of("식별 코드",edit ? "식별 코드와 그룹 및 기준 revision은 변경할 수 없습니다."
                        : code ? "그룹.코드 형식입니다. 새 그룹은 BIZ_ 로 시작합니다." : "CUSTOM.코드 형식입니다. 그룹은 CUSTOM입니다."),
                List.of("표시 내용",code ? edit?"수정 시 빈 칸은 유지합니다. 설명 삭제는 표시 내용을 비우고 CLEAR에 text를 입력하세요.":"선택 입력입니다." : "필수 입력입니다. 기존 메시지의 변수는 유지하세요."),
                List.of("사용 여부","사용 또는 미사용을 입력하세요. 수정 시 빈 칸은 기존값을 유지합니다. 보호된 항목의 상태는 바꿀 수 없습니다."),
                List.of("저장","누락한 행은 삭제되지 않습니다. 한 행이라도 오류가 있으면 저장되지 않습니다."));
        return ExcelTable.template(List.of(tab("META",List.of("항목","값"),List.of(24,40),meta,1),
                tab("GUIDE",List.of("항목","입력 방법"),List.of(22,100),guide,1),
                tab("DATA",KEYS.subList(0,size),WIDTHS,data,2)),bytes,limits);
    }

    static CatalogForm.Data parse(byte[] file, ExcelInput.Limits limits, String menu, String environment) {
        var sheets = ExcelInput.read(file,Set.of("META","GUIDE","DATA"),limits);
        var kind = kind(sheets,menu,environment);
        var data = sheets.get("DATA");
        int size = EDIT.equals(kind) ? KEYS.size() : NEW_COLUMNS;
        if (!KEYS.subList(0,size).equals(data.get(1)) || !LABELS.subList(0,size).equals(data.get(2)))
            throw invalid("DATA 시트의 첫 두 행을 원본 양식과 일치시켜 주세요.");
        return new Data(kind,data);
    }

    static String kind(Map<String,Map<Integer,List<String>>> sheets,String menu,String environment) {
        var metadata = new HashMap<String,String>();
        for (var line : sheets.get("META").values()) {
            if (line.size()!=2 || metadata.putIfAbsent(line.getFirst(),line.getLast())!=null)
                throw invalid("META 시트 항목이 중복되거나 누락되었습니다.");
        }
        String kind = metadata.get("kind");
        if (!menu.equals(metadata.get("menu")) || !environment.equals(metadata.get("environment"))
                || !VERSION.equals(metadata.get("formVersion")) || !EDIT.equals(kind) && !NEW.equals(kind))
            throw invalid("대상 메뉴·환경·유형·양식 버전을 확인하세요. 현재 화면에서 양식을 다시 받으세요.");
        return kind;
    }

    record Data(String kind, Map<Integer,List<String>> rows) {}
    static SafeFailure invalid(String message) { return SafeFailure.invalid("file",message); }
}
