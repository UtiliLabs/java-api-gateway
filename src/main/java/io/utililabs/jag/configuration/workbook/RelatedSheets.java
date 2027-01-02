package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.SettingsTemplate.*;
import io.utililabs.jag.configuration.catalog.CatalogExport;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.*;
import java.util.*;
import java.util.stream.Collectors;

/** 한 설정과 여러 하위 행을 시트별로 분리한다. 업무 ID와 변경 번호를 기준으로 합친다. */
final class RelatedSheets {
    private RelatedSheets() {}
    record Parsed(String kind,List<Row> parents,Map<String,Map<String,List<Row>>> children,
                  List<WorkbookRows.Issue> issues) {}

    static <T extends ConfigurationDocument> CatalogExport.File generate(SettingsTemplate<T> template,boolean edit,
            ManagementActor actor, ObjectAccess scope,Map<String,List<String>> query,ReleaseReader reader,
            ExcelInput.Limits limits,int maxBytes,java.util.function.BiConsumer<ConfigurationKind,ConfigurationDocument> references) {
        var keys = edit ? template.select(actor,scope,query,Math.min(limits.rows(),ConfigurationBatch.MAX_OBJECTS)) : List.<Selection<T>>of();
        if (edit && keys.isEmpty()) throw CatalogForm.invalid("수정할 수 있는 검색 결과가 없습니다.");
        var tabs = new ArrayList<ExcelTable.SheetData<?>>();
        var meta = List.of(List.of("formVersion",CatalogForm.VERSION),List.of("environment",actor.environment()),
                List.of("menu",template.workbookId()),List.of("kind",edit ? CatalogForm.EDIT : CatalogForm.NEW),
                List.of("objects",Integer.toString(keys.size())));
        tabs.add(CatalogForm.tab("META",List.of("항목","값"),List.of(24,38),meta,1));
        tabs.add(TemplateGuide.sheet(template,edit));
        var all = new LinkedHashMap<String,List<List<String>>>();
        for (var selected : keys) {
            var key=selected.code();
            var latest = reader.latest(actor.environment(),selected.type(),key).orElseThrow(SafeFailure::missing);
            if (!scope.allows(latest.id()) || latest.secret()!=null) throw SafeFailure.forbidden();
            references.accept(selected.type().kind(),latest.document());
            for (var entry : template.flatten(key,latest.document()).entrySet()) {
                var rows = all.computeIfAbsent(entry.getKey(),_ -> new ArrayList<>());
                var tab = template.tabs().stream().filter(t->t.name().equals(entry.getKey())).findFirst().orElseThrow();
                int index = 0;
                for (var cells : entry.getValue()) {
                    var line = new ArrayList<>(cells);
                    if ("DATA".equals(entry.getKey())) {
                        line.add(Long.toString(latest.revision()));
                        line.add(latest.version().toString());
                    } else {
                        line.add(WorkbookPatch.key(latest.version(),tab,index++));
                        line.add("UPDATE");
                    }
                    line.add("");
                    if (rows.size()>=limits.rows()) throw CatalogForm.invalid(entry.getKey()+" 시트 행이 너무 많습니다. 검색 범위를 좁히세요.");
                    rows.add(line);
                }
            }
        }
        return render(template,edit,tabs,all,maxBytes,limits,keys.size());
    }

    static CatalogExport.File render(WorkbookShape<?> template,boolean edit,List<ExcelTable.SheetData<?>> tabs,
                                     Map<String,List<List<String>>> all,int bytes,ExcelInput.Limits limits,int count) {
        for (var tab : template.tabs()) {
            var columns = fields(tab,edit);
            var lines = new ArrayList<List<String>>();
            lines.add(columns.stream().map(element -> element.title()).toList());
            lines.addAll(all.getOrDefault(tab.name(),List.of()));
            var excelColumns = new ArrayList<ExcelTable.Column<List<String>>>();
            for (int i=0;i<columns.size();i++) {
                int index = i;
                var column = columns.get(index);
                excelColumns.add(new ExcelTable.Column<>(column.key(),column.width(),
                        line -> cell(column,line.get(index))));
            }
            tabs.add(new ExcelTable.SheetData<>(tab.name(),excelColumns,lines,2));
        }
        return new CatalogExport.File(ExcelTable.template(tabs,bytes,limits),count);
    }

    /** Excel은 유효 숫자 15자리까지만 보장한다. 더 긴 정수는 원문을 보존한다. */
    private static Object cell(Column column,String value) {
        if (column.numeric() && value.length()<=15 && !value.isEmpty() && value.chars().allMatch(Character::isDigit))
            return Long.parseLong(value);
        return value;
    }

    static List<Column> fields(Tab tab,boolean edit) {
        var columns = new ArrayList<Column>(tab.columns());
        if (tab.name().equals("DATA")) {
            if (edit) {
                columns.add(new Column("revision","기준 revision",21));
                columns.add(new Column("baseVersion","기준 버전 (유지)",42));
            }
        } else {
            columns.add(new Column("rowKey","행 키",56));
            columns.add(new Column("action","행 동작",16));
        }
        if (edit) columns.add(new Column("clear","CLEAR (비울 필드)",24));
        return columns;
    }

    static Parsed parse(SettingsTemplate<?> template,byte[] file,ExcelInput.Limits limits,String environment) {
        return parse(template,template.workbookId(),file,limits,environment);
    }

    static Parsed parse(WorkbookShape<?> template,String menu,byte[] file,ExcelInput.Limits limits,String environment) {
        var names = template.tabs().stream().map(element -> element.name()).collect(Collectors.toSet());
        names.addAll(List.of("META","GUIDE"));
        var sheets = ExcelInput.read(file,names,limits);
        var kind = CatalogForm.kind(sheets,menu,environment);
        var parents = new ArrayList<Row>();
        var issues = new ArrayList<WorkbookRows.Issue>();
        var children = new LinkedHashMap<String,Map<String,List<Row>>>();
        for (var tab : template.tabs()) {
            var columns = fields(tab,kind.equals(CatalogForm.EDIT));
            var grid = sheets.get(tab.name());
            if (!columns.stream().map(element -> element.key()).toList().equals(grid.get(1))
                    || !columns.stream().map(element -> element.title()).toList().equals(grid.get(2)))
                throw CatalogForm.invalid(tab.name()+" 시트의 첫 두 행을 복원하세요.");
            for (var entry : grid.entrySet()) {
                var line = entry.getValue();
                if (entry.getKey()<=2 || line.stream().allMatch(text -> text.isBlank())) continue;
                if (line.size()>columns.size()) {
                    issues.add(new WorkbookRows.Issue(tab.name(),entry.getKey(),"열","양식에 없는 열이 있습니다.","원본 양식의 열 수를 확인하세요."));
                    continue;
                }
                var cells = new LinkedHashMap<String,String>();
                for (int i=0;i<line.size();i++) {
                    var column = columns.get(i);
                    var value = line.get(i);
                    // 엑셀이 정수 셀을 지수 표기로 저장해도 소수점 아래 숫자를 버리지 않는다.
                    if (column.numeric() && !value.isBlank() && value.length()<=32) {
                        try {
                            var number = new java.math.BigDecimal(value);
                            if (Math.abs((long)number.scale())<=32) value = Long.toString(number.longValueExact());
                        } catch (ArithmeticException | NumberFormatException invalid) {
                            // 본래의 입력으로 업무 열 검증을 거쳐 시트와 행 위치를 반환한다.
                        }
                    }
                    cells.put(column.key(),value);
                }
                var row = new Row(tab.name(),entry.getKey(),cells);
                String id = template.parentKey(row);
                if ("DATA".equals(tab.name())) {
                    if (id.isBlank() || children.putIfAbsent(id,new HashMap<>())!=null) {
                        issues.add(new WorkbookRows.Issue(tab.name(),row.number(),"id",
                                id.isBlank()?"ID가 없습니다.":"같은 ID가 중복되었습니다.","DATA에서 설정 ID마다 한 행만 작성하세요."));
                        continue;
                    }
                    parents.add(row);
                } else {
                    if (!children.containsKey(id)) {
                        issues.add(new WorkbookRows.Issue(tab.name(),row.number(),"id","연결할 DATA 행이 없습니다.",
                                "DATA의 ID를 확인하고 상세 행의 ID와 일치시키세요."));
                        continue;
                    }
                    children.get(id).computeIfAbsent(tab.name(),_->new ArrayList<>()).add(row);
                }
            }
        }
        if (parents.isEmpty() && issues.isEmpty() || parents.size()>ConfigurationBatch.MAX_OBJECTS)
            throw CatalogForm.invalid("DATA 시트에 1~"+ConfigurationBatch.MAX_OBJECTS+"개 설정을 입력하세요.");
        return new Parsed(kind,parents,children,List.copyOf(issues));
    }
}
