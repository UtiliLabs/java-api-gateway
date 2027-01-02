package io.utililabs.jag.configuration;

import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.configuration.SettingsTemplate.Tab;
import java.util.List;
import java.util.Map;

/** 편집 양식의 행 구조와 업무 문서 변환만 담당한다. 설정 배포와 운영 명령의 저장 권한은 공유하지 않는다. */
public interface WorkbookShape<T> {
    /** 양식의 메뉴 이름이다. */
    String title();
    /** 부모와 상세 시트의 열·입력 도움말이다. */
    List<Tab> tabs();
    /** 같은 파일의 부모와 상세 행을 묶는다. */
    default String parentKey(Row row) { return row.get("id"); }
    /** 저장 문서를 편집 가능한 열로 제한한다. */
    Map<String,List<List<String>>> flatten(String id,T document);
    /** 단건과 동일한 입력 형식으로 만든다. */
    T assemble(Row parent,Map<String,List<Row>> children);
}
