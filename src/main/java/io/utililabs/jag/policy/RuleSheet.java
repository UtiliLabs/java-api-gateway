package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.policy.ValidationDocument.Operator;
import io.utililabs.jag.policy.ValidationDocument.Term;
import java.util.List;
import java.util.TreeMap;

/** 규칙이 여러 행으로 나뉘는 설정 양식의 공통 입력 검사다. */
public final class RuleSheet {
    private RuleSheet() {}

    /** 1부터 빠짐없이 이어지는 규칙 순서만 허용한다. */
    public static List<Row> ordered(List<Row> rows,String key) {
        var result=new TreeMap<Integer,Row>();
        for (var row:rows) {
            int position=row.integer(key);
            if (position<1 || position>rows.size() || result.putIfAbsent(position,row)!=null)
                throw row.error(key,"1부터 중복이나 누락 없이 입력하세요.");
        }
        return List.copyOf(result.values());
    }

    /** 선택 입력의 빈 칸만 null로 변환한다. */
    public static String optional(Row row,String key) { return row.get(key).isEmpty()?null:row.get(key); }

    /** 동작에서 사용하지 않는 열의 숨은 값을 거절한다. */
    public static void empty(Row row,String... keys) {
        for (var key:keys) if (!row.get(key).isEmpty()) throw row.error(key,"이 조건에서는 사용하지 않는 열입니다.");
    }

    /** 검증과 값 설정이 동일한 조건 표현을 읽는다. */
    public static Term term(Row row,String key) {
        return new Term(row.required(key),row.choice("op",Operator.class),optional(row,"value"));
    }
}
