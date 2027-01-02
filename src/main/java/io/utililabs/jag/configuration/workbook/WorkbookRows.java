package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.ConfigurationBatch;
import java.util.*;

/** 검증 요청에서만 사용하는 변경·오류·저장 입력의 공통 수집기다. */
class WorkbookRows {
    record Issue(String sheet,int row,String column,String cause,String fix) {}
    record Field(String sheet,String rowKey,String column,String before,String after) {}
    record Child(String sheet,int add,int update,int remove) {}
    record Change(String action,String id,String name,List<Field> fields,List<Child> children,List<String> impact) {}
    final List<Issue> issues = new ArrayList<>();
    final List<Change> changes = new ArrayList<>();
    final List<ConfigurationBatch.Input> inputs = new ArrayList<>();
    final Map<String,Integer> locations = new LinkedHashMap<>();
    final Map<String,Long> revisions = new HashMap<>();

    /** 원본 조회와 전체 검증 사이에 같은 설정이 갱신되면 새 기준으로 예전 내용을 저장할 수 없게 한다. */
    void verifyRevisions(ConfigurationBatch.Preview preview) {
        for (var item : preview.items()) {
            var check = item.check();
            if (!Objects.equals(revisions.get(check.code()),check.revision()))
                issue(locations.get(check.code()),"기준 revision","읽는 동안 설정이 변경되었습니다. 다시 내려받으세요.");
        }
    }

    void issue(int row,String column,String message) {
        issues.add(new Issue("DATA",row,column,message,"해당 행을 확인하고 다시 검증하세요."));
    }
}
