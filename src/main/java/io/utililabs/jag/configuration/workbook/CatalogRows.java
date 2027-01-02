package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.catalog.*;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.util.*;
import tools.jackson.databind.json.JsonMapper;

/** 요청 안에서만 쓰는 행 변환기다. 그룹 일부가 빠진 파일에서도 기존 코드와 순서를 유지한다. */
final class CatalogRows extends WorkbookRows {
    private record Value(String name,String text,Boolean enabled) {}
    private record Line(int row,String id,String group,Value value,String version,String rowKey,String clear) {}

    private final boolean edit;
    private final boolean codes;
    private final ManagementActor actor;
    private final ReleaseReader reader;

    CatalogRows(CatalogForm.Data data, boolean codes, ManagementActor actor, ReleaseReader reader) {
        this.codes = codes;
        this.actor = actor;
        this.reader = reader;
        edit = CatalogForm.EDIT.equals(data.kind());
        var seen = new HashSet<String>();
        var groups = new LinkedHashMap<String,List<Line>>();
        data.rows().forEach((row, values) -> {
            if (row < 3 || values.stream().allMatch(element -> element.isBlank())) return;
            var line = parse(row,values);
            if (line == null) return;
            if (!seen.add(line.id)) { issue(row,"식별 코드","같은 식별 코드가 두 번 있습니다."); return; }
            var key = codes ? line.group : line.id;
            locations.putIfAbsent(key,row);
            groups.computeIfAbsent(key, _ -> new ArrayList<>()).add(line);
        });
        if (groups.size()>ConfigurationBatch.MAX_OBJECTS)
            issue(3,"식별 코드","그룹 또는 메시지를 "+ConfigurationBatch.MAX_OBJECTS+"개 이하로 나누세요.");
        if (groups.isEmpty() && issues.isEmpty()) issue(3,"식별 코드","입력한 행이 없습니다.");
        if (!issues.isEmpty()) return;
        groups.forEach((key,lines) -> {
            if (codes) codeGroup(key,lines);
            else message(key,lines.getFirst());
        });
    }

    private Line parse(int row,List<String> cells) {
        int size = edit ? CatalogForm.KEYS.size() : CatalogForm.NEW_COLUMNS;
        if (cells.size()>size) { issue(row,"열","양식에 없는 열이 있습니다."); return null; }
        Map<String,String> fields = new HashMap<>();
        for (int i=0;i<size;i++) fields.put(CatalogForm.KEYS.get(i),i<cells.size()?cells.get(i):"");
        var input = InputDocument.of(fields);
        var id = input.text("id",64);
        var group = input.text("group",32);
        var name = edit ? input.optionalText("name",80) : input.text("name",80);
        var text = codes || edit ? input.optionalNote("text",1000) : input.note("text",1000);
        var status = edit ? input.optionalChoice("enabled",List.of("사용","미사용")) : input.choice("enabled",List.of("사용","미사용"));
        var version = edit ? input.text("revision",19) : null;
        String rowKey = edit ? input.text("rowKey",110) : null;
        String clear = edit ? input.optionalText("clear",16) : null;
        if (clear!=null && (!codes || !clear.equals("text") || text!=null)) {
            issue(row,"CLEAR","코드 설명만 비울 수 있습니다. 표시 내용은 비우고 CLEAR에 text를 입력하세요.");
            return null;
        }
        try { input.finish(); }
        catch (SafeFailure f) {
            for (var failure : f.fields()) {
                int i = CatalogForm.KEYS.indexOf(failure.path());
                issue(row,i<0 ? failure.path() : CatalogForm.LABELS.get(i),failure.message());
            }
            return null;
        }
        if (!id.startsWith(group+".") || id.length()<=group.length()+1) {
            issue(row,"그룹","식별 코드의 첫 부분과 그룹이 일치해야 합니다.");
            return null;
        }
        return new Line(row,id,group,new Value(name,text,status==null?null:"사용".equals(status)),version,rowKey,clear);
    }

    private <T extends ConfigurationDocument> ConfigurationItem<T> load(ConfigurationType<T> type,String key) {
        var item = reader.latest(actor.environment(),type,key).orElse(null);
        var object = item == null ? null : item.id();
        actor.requireObject(type.menu()+":view",object);
        actor.requireObject(type.menu()+":import",object);
        actor.requireObject(type.menu()+":edit",object);
        if (item!=null) revisions.put(key,item.revision());
        return item;
    }

    private void codeGroup(String key,List<Line> lines) {
        var current = load(CatalogContributor.CODES,key);
        var base = current == null ? new CodeGroupDocument(key,false,List.of()) : current.document();
        var entries = new LinkedHashMap<String,CodeGroupDocument.Entry>();
        base.codes().forEach(e -> entries.put(e.code(),e));
        for (var line : lines) {
            var code = line.id.substring(key.length()+1);
            var old = entries.get(code);
            var value = check(line,current,old == null ? null : new Value(old.name(),old.description(),old.enabled()));
            if (value==null) continue;
            entries.put(code,new CodeGroupDocument.Entry(code,value.name,value.text,value.enabled));
        }
        add(CatalogContributor.CODES,key,new CodeGroupDocument(base.name(),base.locked(),List.copyOf(entries.values())),current==null);
    }

    private void message(String key,Line line) {
        var current = load(CatalogContributor.MESSAGES,key);
        var old = current == null ? null : current.document();
        var v = check(line,current,old == null ? null : new Value(old.name(),old.text(),old.enabled()));
        if (v==null) return;
        add(CatalogContributor.MESSAGES,key,new MessageDocument(v.name,v.text,v.enabled,
                old!=null && old.locked(),old==null ? List.of() : old.variables()),current==null);
    }

    private Value check(Line line, ConfigurationItem<?> item, Value before) {
        if (edit != (before!=null)) {
            issue(line.row,"식별 코드",edit ? "수정할 항목을 찾을 수 없습니다." : "이미 등록된 항목입니다.");
            return null;
        }
        if (edit && (!Long.toString(item.revision()).equals(line.version) || !(item.id()+"."+line.id).equals(line.rowKey))) {
            issue(line.row,"기준 revision","다른 변경이 있습니다. 최신 양식을 다시 받으세요.");
            return null;
        }
        var fields = new ArrayList<Field>();
        var raw = line.value;
        var after = before==null ? raw : new Value(raw.name==null?before.name:raw.name,
                line.clear!=null?null:raw.text==null?before.text:raw.text,raw.enabled==null?before.enabled:raw.enabled);
        difference(fields,line,"이름",before==null ? null : before.name,after.name);
        difference(fields,line,"표시 내용",before==null ? null : before.text,after.text);
        difference(fields,line,"사용 여부",before==null ? null : before.enabled ? "사용" : "미사용",after.enabled?"사용":"미사용");
        changes.add(new Change(!edit ? "CREATE" : fields.isEmpty() ? "UNCHANGED" : "UPDATE",
                line.id,after.name,fields,List.of(),List.of()));
        return after;
    }

    private static void difference(List<Field> fields,Line line,String column,String old,String value) {
        if (!Objects.equals(old,value)) fields.add(new Field("DATA",line.id,column,Objects.toString(old,""),Objects.toString(value,"")));
    }

    private void add(ConfigurationType<?> type,String key,ConfigurationDocument doc,boolean create) {
        inputs.add(new ConfigurationBatch.Input(type.kind(),key,type.schema(),JsonMapper.shared().writeValueAsString(doc),create));
    }

}
