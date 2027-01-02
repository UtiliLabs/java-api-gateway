package io.utililabs.jag.configuration.workbook;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.SettingsTemplate.*;
import java.util.*;

/** 수정은 저장된 원본에 명시한 변경만 병합한다. 누락 행·빈 셀은 유지하고 파일의 정렬 순서는 사용하지 않는다. */
final class WorkbookPatch {
    private WorkbookPatch() {}

    /** 최신 버전의 임의 UUID와 시트·행의 조합으로 다른 부모나 이전 버전의 행을 구분한다. */
    static String key(UUID version,Tab tab,int index) {
        return version+"."+tab.name()+"."+(index+1);
    }

    static <T extends ConfigurationDocument> @NonNull T apply(SettingsTemplate<T> template,Row parent,
            Map<String,List<Row>> children,ConfigurationItem<T> latest) {
        var original = latest==null ? Map.<String,List<List<String>>>of() : template.flatten(latest.code(),latest.document());
        if (latest!=null && !latest.code().equals(template.storageCode(parent)))
            throw parent.error("id","대상 ID를 확인하세요.");
        var assembled=mergeRows(template,parent,children,original,latest==null?null:latest.version());
        return requireNonNull(latest==null?assembled:template.mergeProtected(assembled,latest.document()));
    }

    /** 저장소에 관계없이 같은 행 키·명시적 삭제·빈 셀 유지 규칙을 적용한다. */
    static <T> T mergeRows(WorkbookShape<T> template,Row parent,Map<String,List<Row>> children,
                           Map<String,List<List<String>>> original,UUID version) {
        var combined = new HashMap<String,List<Row>>();
        for (var tab : template.tabs()) {
            var old = original.getOrDefault(tab.name(),List.of());
            if ("DATA".equals(tab.name())) {
                if (version!=null) {
                    if (!version.toString().equals(parent.required("baseVersion")))
                        throw parent.error("baseVersion","대상 ID와 기준 버전을 확인하세요.");
                    parent = merge(tab,parent,old.getFirst());
                }
                continue;
            }
            var rows = new LinkedHashMap<String,Row>();
            for (int i=0;i<old.size();i++) {
                if (version==null) throw parent.error("baseVersion","기존 행의 기준 버전이 없습니다.");
                String key = key(version,tab,i);
                rows.put(key,merge(tab,new Row(tab.name(),parent.number(),Map.of()),old.get(i)));
            }
            var added = new TreeMap<AddedKey,Row>(AddedKey.ORDER);
            var seen = new HashSet<String>();
            for (var row : children.getOrDefault(tab.name(),List.of())) {
                if (!template.parentKey(parent).equals(template.parentKey(row))) throw row.error("id","DATA의 식별 코드와 일치해야 합니다.");
                var key = row.required("rowKey");
                if (!seen.add(key)) throw row.error("rowKey","같은 행에 두 번 지시할 수 없습니다.");
                var action = row.required("action");
                if ("ADD".equals(action)) {
                    if (!key.matches("[A-Za-z0-9_-]{1,64}")) throw row.error("rowKey","신규 행 키는 영문·숫자·_·-로 1~64자입니다.");
                    if (!row.get("clear").isBlank()) throw row.error("clear","신규 행에는 CLEAR를 사용할 수 없습니다.");
                    added.put(AddedKey.from(key),row);
                    continue;
                }
                if (!rows.containsKey(key)) throw row.error("rowKey","기존 행 키를 확인하세요. 신규 행은 ADD를 지정하세요.");
                if ("DELETE".equals(action)) {
                    if (!row.get("clear").isBlank()) throw row.error("clear","삭제와 CLEAR를 함께 지정할 수 없습니다.");
                    var prior=rows.get(key);
                    for (var field : tab.columns()) {
                        var value=row.get(field.key());
                        if (!value.isBlank() && !prior.get(field.key()).equals(value))
                            throw row.error(field.key(),"삭제할 행에 변경값을 함께 지정할 수 없습니다.");
                    }
                    rows.remove(key);
                } else if ("UPDATE".equals(action)) {
                    var prior = rows.get(key);
                    var updated = merge(tab,row,tab.columns().stream().map(col->prior.get(col.key())).toList());
                    for (var column : tab.identifiers()) {
                        if (!prior.get(column).equals(updated.get(column)))
                            throw row.error(column,"기존 식별자는 변경할 수 없습니다. 삭제와 추가를 구분하세요.");
                    }
                    rows.put(key,updated);
                } else throw row.error("action","ADD, UPDATE, DELETE 중 하나를 지정하세요.");
            }
            added.forEach((key,row)->rows.put(key.original(),row));
            combined.put(tab.name(),List.copyOf(rows.values()));
        }
        return template.assemble(parent,combined);
    }

    // 키 끝의 숫자를 길이와 값으로 비교한다. 64자리도 정수 변환을 하지 않고 앞자리 0은 원래 키로 구별한다.
    private record AddedKey(String prefix,String number,String original) {
        static final Comparator<AddedKey> ORDER=Comparator.comparing((AddedKey key)->key.prefix())
                .thenComparingInt(key->key.number().length()).thenComparing(key->key.number())
                .thenComparing(key->key.original());

        static AddedKey from(String key) {
            int start=key.length();
            while (start>0 && Character.isDigit(key.charAt(start-1))) start--;
            int first=start;
            while (first<key.length()-1 && key.charAt(first)=='0') first++;
            return new AddedKey(key.substring(0,start),key.substring(first),key);
        }
    }

    private static Row merge(Tab tab,Row row,List<String> original) {
        var cells = new HashMap<String,String>();
        // 조건 항목·연산·비교값처럼 함께 비워야 유효한 필드도 한 번의 원자 저장으로 처리한다.
        var cleared=new HashSet<String>();
        String clear=row.get("clear");
        if (!clear.isBlank()) {
            for (String part:clear.split(",",tab.clearable().size()+1)) {
                String key=part.strip();
                if (key.isEmpty() || !tab.clearable().contains(key) || !cleared.add(key))
                    throw row.error("clear","비울 수 있는 필드 키를 쉼표로 구분해 중복 없이 입력하세요.");
            }
        }
        for (int i=0;i<tab.columns().size();i++) {
            var key = tab.columns().get(i).key();
            var value = row.get(key);
            if (cleared.contains(key)) {
                if (!value.isBlank()) throw row.error(key,"값 입력과 CLEAR를 동시에 지정할 수 없습니다.");
                cells.put(key,"");
            } else cells.put(key,value.isBlank()?original.get(i):value);
        }
        return new Row(tab.name(),row.number(),cells);
    }
}
