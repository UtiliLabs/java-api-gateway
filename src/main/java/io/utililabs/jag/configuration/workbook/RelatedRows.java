package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.SettingsTemplate.*;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.shared.*;
import java.util.*;
import tools.jackson.databind.json.JsonMapper;

/** 부모의 기준 번호와 권한을 확인한 후에만 하위 행을 조립한다. 변경 표는 실제 저장 판정과 같은 적용본을 기준으로 한다. */
final class RelatedRows extends WorkbookRows {
    private final SettingsTemplate<?> template;

    <T extends ConfigurationDocument> RelatedRows(RelatedSheets.Parsed form, SettingsTemplate<T> template,
            ManagementActor actor,ReleaseReader reader) {
        this.template = template;
        issues.addAll(form.issues());
        if (!issues.isEmpty()) return;
        boolean edit = CatalogForm.EDIT.equals(form.kind());
        for (var row : form.parents()) {
            try {
                var type=template.typeFor(row);
                if (!type.menu().equals(template.type().menu()) || type.approval()!=template.type().approval()
                        || type.document()!=template.type().document()) throw SafeFailure.forbidden();
                var id = template.storageCode(row);
                var latest = reader.latest(actor.environment(),type,id).orElse(null);
                var object = latest==null ? null : latest.id();
                for (var action : List.of(":view",":import",":edit")) actor.requireObject(type.menu()+action,object);
                if (latest!=null && latest.secret()!=null) throw SafeFailure.forbidden();
                if (edit && (latest==null || !Long.toString(latest.revision()).equals(row.get("revision"))))
                    throw row.error("revision","기준 번호가 다릅니다. 최신 양식을 내려받으세요.");
                if (!edit && latest!=null) throw row.error("id","이미 등록된 ID입니다.");
                var document = WorkbookPatch.apply(template,row,form.children().get(template.parentKey(row)),latest);
                if (latest!=null) revisions.put(id,latest.revision());
                locations.put(id,row.number());
                inputs.add(new ConfigurationBatch.Input(type.kind(),id,type.schema(),
                        JsonMapper.shared().writeValueAsString(document),!edit,true));
            } catch (SafeFailure failure) {
                if (failure.kind()!=SafeFailure.Kind.INVALID || failure.fields().isEmpty()) throw failure;
                for (var field : failure.fields()) {
                    var parts = field.path().split("!",3);
                    if (parts.length==3) issues.add(new Issue(parts[0],Integer.parseInt(parts[1]),columnName(parts[0],parts[2]),
                            field.message(),"해당 셀을 수정하고 다시 검증하세요."));
                    else issue(row.number(),field.path(),field.message());
                }
            } catch (IllegalArgumentException invalid) {
                issue(row.number(),"설정","입력 형식과 하위 행의 조합을 확인하세요.");
            }
        }
    }

    @Override String columnName(String sheet,String key) {
        if ("revision".equals(key)) return "기준 revision";
        for (var tab:template.tabs()) {
            if (!tab.name().equals(sheet)) continue;
            for (var column:tab.columns()) if (column.key().equals(key)) return column.title();
        }
        // 모델 수준의 항목은 실제 열과 같지 않을 수 있다. 알 수 있는 원래 입력 키는 유지한다.
        return key;
    }

    void compare(ConfigurationBatch.Preview preview,Map<String,List<String>> impacts) {
        for (var item : preview.items()) changes.add(compare(template,item,impacts));
    }

    private static <T extends ConfigurationDocument> Change compare(SettingsTemplate<T> template,
            ConfigurationBatch.Comparison item,Map<String,List<String>> impacts) {
        var id = item.check().code();
        var old = item.active()==null ? Map.<String,List<List<String>>>of() :
                template.flatten(id,template.type().document().cast(item.active()));
        var next = template.flatten(id,template.type().document().cast(item.incoming()));
        var impact = new ArrayList<>(impacts.getOrDefault(id,List.of()));
        if (!Objects.equals(item.active(),item.latest())) impact.add("최신 후보와 적용본이 다릅니다. 변경 내역은 적용본 기준입니다.");
        return compareRows(template,id,item.incoming().name(),old,next,impact,
                !item.check().changed()?"UNCHANGED":item.check().revision()==null?"CREATE":"UPDATE");
    }

    static Change compareRows(WorkbookShape<?> template,String id,String name,Map<String,List<List<String>>> old,
                              Map<String,List<List<String>>> next,List<String> impact,String action) {
        var fields = new ArrayList<Field>();
        var totals = new ArrayList<Child>();
        for (var tab : template.tabs()) {
            var before = old.getOrDefault(tab.name(),List.of());
            var after = next.getOrDefault(tab.name(),List.of());
            var prior = indexed(tab,before);
            var current = indexed(tab,after);
            int added=0, removed=0, updated=0;
            var keys = new LinkedHashSet<>(prior.keySet());
            keys.addAll(current.keySet());
            for (var key : keys) {
                var a = prior.get(key);
                var b = current.get(key);
                if (Objects.equals(a,b)) continue;
                if (a==null) added++;
                else if (b==null) removed++;
                else updated++;
                for (int i=0;i<tab.columns().size();i++) {
                    String left = a==null ? "" : a.get(i), right = b==null ? "" : b.get(i);
                    if (!left.equals(right)) fields.add(new Field(tab.name(),String.join(" / ",key),tab.columns().get(i).title(),left,right));
                }
            }
            if (!"DATA".equals(tab.name()) && added+updated+removed>0)
                totals.add(new Child(tab.name(),added,updated,removed));
            if (added+removed==0 && !before.equals(after) && !List.copyOf(prior.keySet()).equals(List.copyOf(current.keySet())))
                fields.add(new Field(tab.name(),id,"행 순서",labels(prior),labels(current)));
        }
        return new Change(action,id,name,fields,totals,impact);
    }

    private static String labels(Map<List<String>,List<String>> index) {
        return String.join(", ",index.keySet().stream().map(k->String.join(" / ",k)).toList());
    }

    /** 비교는 표시 문자열이 아닌 복합 키로 한다. 열 위치·시트 이름이 달라져도 같은 템플릿 정의를 사용한다. */
    private static Map<List<String>,List<String>> indexed(Tab tab,List<List<String>> rows) {
        var result = new LinkedHashMap<List<String>,List<String>>();
        var columns=tab.columns().stream().map(column -> column.key()).toList();
        var indices=tab.comparisonKeys().stream().map(columns::indexOf).toList();
        for (var line:rows) {
            var key=indices.stream().map(index -> line.get(index)).toList();
            if (result.putIfAbsent(key,line)!=null) throw CatalogForm.invalid(tab.name()+" 시트의 중복 행을 확인하세요.");
        }
        return result;
    }
}
