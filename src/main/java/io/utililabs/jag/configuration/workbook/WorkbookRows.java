package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.configuration.ConfigurationProblem;
import io.utililabs.jag.shared.FieldFailure;
import java.util.*;

/** 검증 요청에서만 사용하는 변경·오류·저장 입력의 공통 수집기다. */
class WorkbookRows {
    record Issue(String sheet,int row,String column,String cause,String fix) {}
    record Field(String sheet,String rowKey,String column,String before,String after) {}
    record Child(String sheet,int add,int update,int remove) {}
    record Change(String action,String id,String name,List<Field> fields,List<Child> children,List<String> impact) {}
    private boolean externalProblem;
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

    /** 외부 참조자의 설정 ID나 문구를 노출하지 않고 파일의 같은 종류·ID만 행에 연결한다. */
    void problem(ConfigurationProblem problem) {
        var row=locations.get(problem.code());
        if (row!=null && inputs.stream().anyMatch(i->i.kind()==problem.kind() && i.code().equals(problem.code()))) {
            issue(row,"설정",problem.message());
        } else if (!externalProblem) {
            externalProblem=true;
            unlocated("연결된 운영 설정과 호환되지 않습니다.","영향 거래와 참조 설정을 확인하고 다시 검증하세요.");
        }
    }

    /** items 인덱스는 파일 행 번호가 아니다. 검증기가 돌려준 업무 ID로 원래 행을 찾는다. */
    void problem(FieldFailure failure) {
        var row=locations.get(failure.row());
        if (row==null) {
            unlocated(failure.message(),"파일 전체의 항목과 연결 관계를 확인하세요.");
            return;
        }
        var path=Objects.toString(failure.path(),"");
        int start=path.indexOf("].");
        issue(row,start<0?"설정":columnName("DATA",path.substring(start+2)),failure.message());
    }

    String columnName(String sheet,String key) {
        int index=CatalogForm.KEYS.indexOf(key);
        return index<0?"설정":CatalogForm.LABELS.get(index);
    }

    private void unlocated(String message,String fix) {
        issues.add(new Issue("전체",0,"설정",message,fix));
    }

    void issue(int row,String column,String message) {
        issues.add(new Issue("DATA",row,column,message,"해당 행을 확인하고 다시 검증하세요."));
    }
}
