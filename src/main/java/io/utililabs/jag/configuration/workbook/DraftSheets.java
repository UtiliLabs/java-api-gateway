package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.catalog.CatalogExport;
import io.utililabs.jag.configuration.workbook.SettingsWorkbookService.*;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.excel.ExcelInput;
import io.utililabs.jag.shared.excel.ExcelTable;
import java.time.Instant;
import java.util.*;

/** 실행·배포와 분리한 문서도 같은 시트 검사, 행 병합, 오류 위치와 변경 내역을 사용한다. */
final class DraftSheets {
    private DraftSheets() {}

    static <T> CatalogExport.File download(DraftWorkbook<T> store,ManagementActor actor,ConfigurationSnapshot base,
            boolean edit,Map<String,List<String>> query,ExcelInput.Limits limits,int output) {
        var shape=store.shape(actor,base);
        var selected=edit ? store.select(actor,base,query,Math.min(limits.rows(),ConfigurationBatch.MAX_OBJECTS))
                : List.<DraftWorkbook.Original<T>>of();
        if (edit && selected.isEmpty()) throw CatalogForm.invalid("편집할 수 있는 검색 결과가 없습니다.");
        var tabs=new ArrayList<ExcelTable.SheetData<?>>();
        var meta=List.of(List.of("formVersion",CatalogForm.VERSION),List.of("environment",actor.environment()),
                List.of("menu",store.menu()),List.of("kind",edit?CatalogForm.EDIT:CatalogForm.NEW),
                List.of("objects",Integer.toString(selected.size())));
        tabs.add(CatalogForm.tab("META",List.of("항목","값"),List.of(24,38),meta,1));
        tabs.add(TemplateGuide.sheet(shape,edit,"전건 검증 후 편집 자료만 저장합니다. 실행이나 예약은 상세 화면에서 따로 확인하세요."));
        var all=new LinkedHashMap<String,List<List<String>>>();
        for (var item:selected) {
            var values=shape.flatten(item.id(),item.document());
            for (var tab:shape.tabs()) {
                int index=0;
                var lines=all.computeIfAbsent(tab.name(),_->new ArrayList<>());
                for (var cells:values.getOrDefault(tab.name(),List.of())) {
                    var line=new ArrayList<>(cells);
                    if ("DATA".equals(tab.name())) {
                        line.add(Long.toString(item.revision()));
                        line.add(item.version().toString());
                    } else {
                        line.add(WorkbookPatch.key(item.version(),tab,index++));
                        line.add("UPDATE");
                    }
                    line.add("");
                    if (lines.size()>=limits.rows()) throw CatalogForm.invalid("대상 행이 많습니다. 검색 범위를 좁혀 주세요.");
                    lines.add(line);
                }
            }
        }
        return RelatedSheets.render(shape,edit,tabs,all,Math.min(output,limits.bytes()),selected.size());
    }

    /** 저장 요청에서는 잠금 이후 전체 행을 재검증하며 확인한 파일과 동일할 때만 저장한다. */
    static <T> Result process(DraftWorkbook<T> store,ManagementActor actor,ConfigurationSnapshot base,
            RelatedSheets.Parsed form,Upload input,Instant now,boolean save) {
        var rows=new WorkbookRows();
        rows.issues.addAll(form.issues());
        var shape=store.shape(actor,base);
        var edit=CatalogForm.EDIT.equals(form.kind());
        var ids=form.parents().stream().map(row->shape.parentKey(row)).toList();
        var originals=edit && rows.issues.isEmpty()?store.originals(actor,base,ids,save):Map.<String,DraftWorkbook.Original<T>>of();
        var changes=new ArrayList<DraftWorkbook.Change<T>>();
        if (rows.issues.isEmpty()) {
            for (var row:form.parents()) {
                try {
                    var id=shape.parentKey(row);
                    var prior=originals.get(id);
                    if (edit && (prior==null || !Long.toString(prior.revision()).equals(row.get("revision"))))
                        throw row.error("revision","편집 대상과 기준 번호를 확인하세요.");
                    var old=prior==null?Map.<String,List<List<String>>>of():shape.flatten(id,prior.document());
                    var document=WorkbookPatch.mergeRows(shape,row,form.children().get(id),old,prior==null?null:prior.version());
                    var impact=store.validate(actor,base,document,now);
                    var next=shape.flatten(id,document);
                    String action=!edit?"CREATE":old.equals(next)?"UNCHANGED":"UPDATE";
                    rows.changes.add(RelatedRows.compareRows(shape,id,shape.title(),old,next,impact,action));
                    if (!old.equals(next)) changes.add(new DraftWorkbook.Change<>(prior,document));
                } catch (SafeFailure failure) {
                    if (failure.kind()!=SafeFailure.Kind.INVALID || failure.fields().isEmpty()) throw failure;
                    for (var field:failure.fields()) {
                        var location=field.path().split("!",3);
                        if (location.length==3) rows.issues.add(new WorkbookRows.Issue(location[0],Integer.parseInt(location[1]),
                                location[2],field.message(),"해당 셀을 수정하고 다시 검증하세요."));
                        else rows.issue(row.number(),field.path(),field.message());
                    }
                }
            }
        }
        var binding=SettingsWorkbookService.binding(actor,store.menu(),input.file(),List.of(base.generation(),rows.changes,rows.issues));
        var review=new Review(binding,form.kind(),actor.environment(),List.copyOf(rows.issues),
                rows.issues.isEmpty()?List.copyOf(rows.changes):List.of(),false,false);
        if (!save) return new Result(review,List.of());
        if (!rows.issues.isEmpty() || !binding.equals(input.validationId()) || Boolean.TRUE.equals(input.immediate()))
            throw SafeFailure.conflict();
        if (changes.isEmpty()) throw CatalogForm.invalid("변경할 내용이 없습니다.");
        return new Result(review,store.save(actor,base,changes));
    }

    record Result(Review review,List<String> ids) {}
}
