package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.SettingsTemplate;
import io.utililabs.jag.configuration.WorkbookShape;
import io.utililabs.jag.shared.excel.ExcelTable;
import java.util.ArrayList;
import java.util.List;

/** 입력 시트 밖의 작성 안내다. 서버가 실제 허용하는 지시와 같은 템플릿에서 생성한다. */
final class TemplateGuide {
    private TemplateGuide() {}

    static ExcelTable.SheetData<List<String>> sheet(SettingsTemplate<?> template,boolean edit) {
        return sheet(template,edit,template.type().approval()?"저장 후 승인 신청합니다. 적용은 별도로 진행하세요.":"전건 저장과 함께 적용을 요청합니다.");
    }

    static ExcelTable.SheetData<List<String>> sheet(WorkbookShape<?> template,boolean edit,String save) {
        var rows=new ArrayList<List<String>>();
        note(rows,"입력","첫 두 행은 유지하고 3행부터 입력하세요. 예시는 실제 환경의 값으로 바꾸세요.");
        note(rows,"저장",save);
        note(rows,"신규 상세","각 상세 행에 DATA의 ID와 ADD를 입력하세요. 같은 설정·시트 안에서 행 키는 중복될 수 없습니다. 순서 열이 우선입니다. 순서 열이 없으면 같은 접두사의 새 행은 끝 번호 순입니다(NEW-2 → NEW-10).");
        note(rows,"정렬","신규 행은 행 키의 문자순으로 기존 행 뒤에 추가합니다. 001, 002처럼 자릿수를 맞추세요.");
        if (edit) {
            note(rows,"수정","빈 셀과 생략한 상세 행은 기존 값을 유지합니다. 식별자를 바꾸려면 상세 행을 삭제하고 추가하세요.");
            note(rows,"삭제","행 동작만 DELETE로 바꾸세요. 같은 행에서 수정이나 CLEAR를 함께 지시할 수 없습니다.");
            rows.add(List.of("DATA","revision","기준 revision","정수","유지","내려받은 그대로"));
            rows.add(List.of("DATA","baseVersion","기준 버전","문자","유지","내려받은 그대로"));
        }
        for (var tab:template.tabs()) {
            note(rows,tab.name(),tab.guide());
            note(rows,tab.name(),"변경 비교 키 · "+String.join(" + ",tab.comparisonKeys()));
            for (int i=0;i<tab.columns().size();i++) {
                var column=tab.columns().get(i);
                String rule=tab.identifiers().contains(column.key()) ? (edit?"기존 식별자 유지":"식별자")
                        : tab.clearable().contains(column.key())?"선택 입력":edit?"빈칸 유지":"필수 입력";
                if (tab.example().get(i).isBlank()) rule=edit?"기존 값 유지, 신규 생략 가능":"신규 생략 가능";
                rows.add(List.of(tab.name(),column.key(),column.title(),column.numeric()?"정수":"문자",rule,
                        tab.example().get(i)));
            }
            if (!"DATA".equals(tab.name())) {
                rows.add(List.of(tab.name(),"rowKey","행 키","문자","신규 영문·숫자·_·- 1~64자, 기존 키 유지","001"));
                rows.add(List.of(tab.name(),"action","행 동작","문자",edit?"ADD / UPDATE / DELETE":"ADD","ADD"));
            }
            if (edit) rows.add(List.of(tab.name(),"clear","CLEAR","필드 키",
                    tab.clearable().isEmpty()?"사용 불가":"비울 셀은 빈칸으로 유지하고 필드 키 하나 입력",
                    tab.clearable().stream().sorted().findFirst().orElse("")));
        }
        return CatalogForm.tab("GUIDE",List.of("시트","필드 키","열 이름","유형","입력 방법","예시"),
                List.of(18,24,30,14,106,46),rows,1);
    }

    private static void note(List<List<String>> rows,String sheet,String note) {
        rows.add(List.of(sheet,"","","",note,""));
    }
}
