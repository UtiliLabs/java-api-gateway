package io.utililabs.jag.configuration.workbook;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.catalog.*;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.shared.excel.DownloadAccess;
import io.utililabs.jag.shared.excel.ExcelInput;
import io.utililabs.jag.shared.excel.ExcelTable;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import java.util.concurrent.Semaphore;
import java.util.function.Supplier;
import tools.jackson.databind.json.JsonMapper;

/** 파일은 검증 또는 저장 요청 동안에만 보유한다. 저장 시 파일·세션·권한·변경 번호를 다시 대조한다. */
public final class SettingsWorkbookService {
    private final ManagementGuard guard;
    private final ActiveConfiguration active;
    private final ReleaseReader reader;
    private final ConfigurationBatch batch;
    private final ConfigurationBatch.Submission submission;
    private final AdministrationAudit audit;
    private final CommonCodeQuery codes;
    private final CommonMessageQuery messages;
    private final Map<String,SettingsTemplate<?>> templates;
    private final Map<String,DraftWorkbook<?>> drafts;
    private final ConfigurationAuthority authority;
    private final io.utililabs.jag.configuration.revision.ReleaseStore releases;
    private final org.springframework.jdbc.core.simple.JdbcClient db;
    private final Semaphore parsing = new Semaphore(1);

    /** 관리 노드에서만 등록한다. 단건과 동일한 승인·적용·감사 경계를 사용한다. */
    public SettingsWorkbookService(ManagementGuard guard, ActiveConfiguration active, ReleaseReader reader,
            ConfigurationBatch batch, ConfigurationBatch.Submission submission, AdministrationAudit audit,
            CommonCodeQuery codes, CommonMessageQuery messages,List<SettingsTemplate<?>> templates,
            List<DraftWorkbook<?>> drafts,ConfigurationAuthority authority,
            io.utililabs.jag.configuration.revision.ReleaseStore releases,org.springframework.jdbc.core.simple.JdbcClient db) {
        this.drafts=drafts.stream().collect(java.util.stream.Collectors.toUnmodifiableMap(d->d.menu(),d->d));
        this.authority=authority;
        this.releases=releases;
        this.db=db;
        this.guard=guard;
        this.active=active;
        this.reader=reader;
        this.batch=batch;
        this.submission=submission;
        this.audit=audit;
        this.codes=codes;
        this.messages=messages;
        this.templates=templates.stream().collect(java.util.stream.Collectors.toUnmodifiableMap(t->t.workbookId(),t->t));
    }

    // 등록된 양식의 소유 메뉴만 권한 키로 쓴다. URL과 META는 탭별 양식 ID로 분리한다.
    private String owner(String menu) {
        var form=template(menu);
        return form==null ? menu : form.type().menu();
    }

    private SettingsTemplate<?> template(String menu) {
        if (drafts.containsKey(menu) || "common-codes".equals(menu) || "common-messages".equals(menu)) return null;
        var template = templates.get(menu);
        if (template==null) throw SafeFailure.missing();
        return template;
    }

    /** 빈 등록 양식과 변경 번호를 포함한 편집 양식의 열을 구분한다. */
    public record Sheet(String name,String title,String purpose,String key,int columns,int newColumns) {}
    /** 로그인 환경의 실제 업로드 제한과 양식 정보를 제공한다. */
    public record Layout(String route,String title,String formVersion,List<Sheet> sheets,List<String> excluded,int maxBytes) {}

    /** 메뉴 조회 권한을 확인한 뒤 양식 메타데이터만 전달한다. */
    public Layout layout(String menu) {
        var template = template(menu);
        boolean code = "common-codes".equals(menu);
        if (drafts.containsKey(menu)) return guard.readScoped(owner(menu)+":view",actor->{
            var shape=drafts.get(menu).shape(actor,authority.operating(actor));
            return new Layout(menu,shape.title(),CatalogForm.VERSION,
                    shape.tabs().stream().<Sheet>map(tab->new Sheet(tab.name(),tab.name(),tab.guide(),
                            tab.columns().getFirst().title(),RelatedSheets.fields(tab,true).size(),
                            RelatedSheets.fields(tab,false).size())).toList(),
                    List.of("실행·예약·승인 내역은 편집 양식에서 제외합니다."),limits().bytes());
        });
        if (template!=null) return guard.readScoped(owner(menu)+":view",_ -> new Layout(menu,template.title(),
                CatalogForm.VERSION,template.tabs().stream().<Sheet>map(tab -> new Sheet(tab.name(),tab.name(),tab.guide(),
                tab.columns().getFirst().title()+("DATA".equals(tab.name())?"":" + 행 키"),
                RelatedSheets.fields(tab,true).size(),RelatedSheets.fields(tab,false).size())).toList(),
                List.of("비밀 원문·실행 상태·승인 및 적용 이력은 편집 양식에서 제외합니다."),limits().bytes()));
        return guard.readScoped(owner(menu)+":view", _ -> new Layout(menu,CatalogForm.title(code),CatalogForm.VERSION,
                List.<Sheet>of(new Sheet("DATA",CatalogForm.title(code),"항목 1개 = 1행 · 신규는 기준 revision 제외",
                        "식별 코드",CatalogForm.KEYS.size(),CatalogForm.NEW_COLUMNS)),
                List.of("보호 여부·변수·참조 수·적용 상태는 서버에서 관리합니다."),limits().bytes()));
    }

    /** 업로드 본문은 로그에 넣지 않는다. */
    public record Upload(byte[] file,String validationId,String reason,Boolean immediate) {
        @Override public String toString() { return "설정 양식"; }
    }
    /** 검증한 파일의 변경 또는 오류 중 한 쪽만 노출한다. */
    public record Review(String validationId,String kind,String environment,List<WorkbookRows.Issue> issues,
                         List<WorkbookRows.Change> changes,boolean approval,boolean canApprove) {}
    /** 저장 완료는 노드 반영과 구분한다. */
    public record Saved(List<String> candidateIds, UUID deployment,UUID approval,boolean pendingApproval) {}
    private record Prepared(Review review,List<ConfigurationBatch.Input> inputs,ConfigurationBatch.Evidence evidence) {}
    private record Generated(DownloadAccess access,CatalogExport.File file) {}

    /** 권한 확인 후에만 본문을 읽고 압축 해제 전부터 동시 메모리 사용을 제한한다. */
    public <T> T process(String menu,Supplier<Upload> source,java.util.function.Function<Upload,T> handler) {
        template(menu); // 미등록 경로의 파일은 본문을 읽기 전에 거부한다.
        guard.readScoped(owner(menu)+":import", _ -> true);
        if (!parsing.tryAcquire()) throw SafeFailure.limited();
        try {
            var input = source.get();
            if (input.file()==null) throw CatalogForm.invalid("파일을 선택하세요.");
            try { return handler.apply(input); }
            finally { Arrays.fill(input.file(),(byte)0); }
        } finally {
            parsing.release();
        }
    }

    private ExcelInput.Limits limits() {
        var book = active.current().part(CodeBook.class);
        return new ExcelInput.Limits(Integer.parseInt(book.name("EXCEL_POLICY","MAX_MIB"))*1024*1024,
                Integer.parseInt(book.name("EXCEL_POLICY","INFLATED_MIB"))*1024*1024,
                Integer.parseInt(book.name("EXCEL_POLICY","UPLOAD_ROWS")));
    }

    private int output() {
        return Integer.parseInt(active.current().part(CodeBook.class).name("EXCEL_POLICY","EXPORT_MIB"))*1024*1024;
    }

    /** 현재 목록과 같은 검색 조건으로 읽되 수정 가능한 행만 제공한다. */
    public CatalogExport.File download(String menu,boolean edit,Map<String,List<String>> query) {
        var template = template(menu);
        boolean code = "common-codes".equals(menu);
        // 빈 양식은 기존 설정·행·참조를 읽지 않는다. 기존 파일에는 조회·내려받기·수정의 교집합을 적용한다.
        java.util.function.Function<ManagementActor,Generated> generate=actor -> {
            var scope = edit ? ObjectActions.download(actor,owner(menu),true,false) : ObjectActions.of(actor,owner(menu));
            var environment = actor.environment();
            var policy = limits();
            if (!edit && !scope.create()) throw SafeFailure.forbidden();
            if (drafts.containsKey(menu)) return new Generated(new DownloadAccess(actor),DraftSheets.download(drafts.get(menu),actor,
                    authority.operating(actor),edit,query,policy,output()));
            if (template!=null) {
                SettingsTemplate<?> bound=edit ? template.forWorkbook(actor) : template;
                return new Generated(new DownloadAccess(actor),RelatedSheets.generate(bound,edit,actor,scope.view(),
                        query,reader,policy,output(),edit ? batch.referenceGuard(actor) : (_,_) -> {}));
            }
            List<CatalogRow> rows = !edit ? List.of() : code ? codes.export(query,scope,policy.rows())
                    : messages.export(query,scope,policy.rows());
            if (edit && rows.isEmpty()) throw CatalogForm.invalid("수정할 수 있는 행이 없습니다.");
            if (rows.stream().map(element -> element.object()).distinct().count()>ConfigurationBatch.MAX_OBJECTS)
                throw CatalogForm.invalid("편집할 그룹 또는 메시지를 "+ConfigurationBatch.MAX_OBJECTS+"개 이하로 좁혀 주세요.");
            var data = CatalogForm.file(code,edit,environment,rows,output(),policy);
            return new Generated(new DownloadAccess(actor),new CatalogExport.File(data,rows.size()));
        };
        var generated=edit ? guard.report(owner(menu),generate) : guard.registrationForm(owner(menu),generate);
        return guard.changeObject(owner(menu)+(edit?":export":":edit"),actor -> {
            generated.access().verify(actor);
            audit.record(actor, AuditEntry.of(AuditAction.EXPORT,menu,null,menu)
                    .summary(edit ? "설정 전체 양식 "+generated.file.count()+"행" : "신규 등록 양식"));
            return generated.file;
        });
    }

    /** 원본 파일을 보관하지 않고 현재 로그인과 검증 결과에 묶인 확인값을 준다. */
    public Review validate(String menu,Upload upload) {
        if (drafts.containsKey(menu)) return draft(menu,upload,null).review();
        return review(menu,upload).review();
    }

    private DraftSheets.Result draft(String menu,Upload upload,String reason) {
        var store=drafts.get(menu);
        // 압축 파일은 환경 잠금을 잡기 전에 처리한다. 잠금 이후 원본·권한·시각은 다시 읽는다.
        var owner=guard.readScoped(owner(menu)+":import",actor->actor);
        var form=RelatedSheets.parse(store.shape(owner,active.current()),menu,upload.file(),limits(),owner.environment());
        java.util.function.Function<ManagementActor,DraftSheets.Result> run=actor->{
            if (!owner.environment().equals(actor.environment()) || !owner.sessionId().equals(actor.sessionId())
                    || !owner.userId().equals(actor.userId())) throw SafeFailure.forbidden();
            if (reason!=null) releases.lock(actor.environment());
            var base=authority.operating(actor);
            var now=db.sql("SELECT clock_timestamp()").query(java.time.OffsetDateTime.class).single().toInstant();
            var result=DraftSheets.process(store,actor,base,form,upload,now,reason!=null);
            if (reason!=null) audit.record(actor,AuditEntry.of(AuditAction.IMPORT,menu,null,menu)
                    .reason(reason).summary("편집 자료 "+result.ids().size()+"건 저장"));
            return result;
        };
        return reason==null?guard.readScoped(owner(menu)+":import",run):guard.changeObject(owner(menu)+":import",run);
    }

    private Prepared review(String menu,Upload upload) {
        var template = template(menu);
        boolean code = "common-codes".equals(menu);
        String environment = guard.readScoped(owner(menu)+":import",value -> value.environment());
        var form = template==null ? CatalogForm.parse(upload.file(),limits(),menu,environment) : null;
        var related = template==null ? null : RelatedSheets.parse(template,upload.file(),limits(),environment);
        return guard.readScoped(owner(menu)+":import",actor -> {
            if (!environment.equals(actor.environment())) throw SafeFailure.forbidden();
            WorkbookRows rows = template==null ? new CatalogRows(form,code,actor,reader) :
                    new RelatedRows(related,template.forWorkbook(actor),actor,reader);
            boolean approval = false;
            boolean canApprove = false;
            ConfigurationBatch.Evidence evidence = null;
            if (rows.issues.isEmpty()) {
                try {
                    var preview = batch.preview(actor,rows.inputs);
                    rows.verifyRevisions(preview);
                    approval = preview.items().stream().anyMatch(row->row.check().decisionRequired());
                    if (rows instanceof RelatedRows data) data.compare(preview,batch.impacts(actor,preview));
                    canApprove = approval && preview.canApprove();
                    if (rows.issues.isEmpty()) evidence = new ConfigurationBatch.Evidence(preview.generation(),
                            preview.items().stream().map(value -> value.check()).toList());
                } catch (ConfigurationRejected failure) {
                    for (var p : failure.problems()) rows.problem(p);
                } catch (SafeFailure failure) {
                    if (failure.kind()!=SafeFailure.Kind.INVALID || failure.fields().isEmpty()) throw failure;
                    for (var f : failure.fields()) rows.problem(f);
                }
            }
            // 오류가 난 경우에도 표시한 오류와 영향 범위가 바뀐 자료는 이전 검증으로 내려받지 못한다.
            var id = binding(actor,menu,upload.file(),Arrays.asList(evidence,rows.changes,rows.issues));
            var result = new Review(id,related==null?Objects.requireNonNull(form).kind():related.kind(),environment,List.copyOf(rows.issues),
                    rows.issues.isEmpty()?List.copyOf(rows.changes):List.of(),approval,canApprove);
            return new Prepared(result,List.copyOf(rows.inputs),evidence);
        });
    }

    static String binding(ManagementActor actor,String menu,byte[] file,Object evidence) {
        try {
            var hash = MessageDigest.getInstance("SHA-256");
            hash.update(file);
            // 비교표가 클 수 있으므로 별도 전체 JSON 배열을 만들지 않고 직렬화하면서 해시를 계산한다.
            var stream=new java.security.DigestOutputStream(java.io.OutputStream.nullOutputStream(),hash);
            JsonMapper.shared().writeValue(stream,Arrays.asList(actor.sessionId(),actor.environment(),menu,evidence));
            return HexFormat.of().formatHex(hash.digest());
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException(unavailable);
        }
    }

    /** 행 오류 목록은 다시 검증한 동일 파일에서만 생성한다. */
    public CatalogExport.File issues(String menu, Upload upload) {
        var access=guard.readScoped(owner(menu)+":import",DownloadAccess::new);
        var review = validate(menu,upload);
        if (!review.validationId().equals(upload.validationId()) || review.issues().isEmpty()) throw SafeFailure.conflict();
        var rows = review.issues().stream().map(i -> List.of(i.sheet(),i.row()>0?Integer.toString(i.row()):"—",i.column(),i.cause(),i.fix())).toList();
        var sheet = CatalogForm.tab("ERRORS",List.of("시트","행","열","원인","해결 방법"),List.of(16,10,24,65,55),rows,1);
        var file = new CatalogExport.File(ExcelTable.workbook(List.of(sheet),output()),rows.size());
        return guard.changeObject(owner(menu)+":import",actor -> {
            access.verify(actor);
            audit.record(actor, AuditEntry.of(AuditAction.EXPORT,menu,null,menu)
                    .summary("설정 양식 검증 오류 "+rows.size()+"건"));
            return file;
        });
    }

    /** 입력 검증과 실제 쓰기 사이 변경은 공통 묶음 저장기가 환경 잠금 안에서 거절한다. */
    public Saved save(String menu, Upload upload) {
        var reason = upload.reason()==null ? "" : upload.reason().strip();
        if (reason.isBlank() || reason.length()>500 || reason.chars().anyMatch(Character::isISOControl))
            throw SafeFailure.invalid("reason","사유를 제어 문자 없이 1~500자로 입력하세요.");
        if (drafts.containsKey(menu)) return new Saved(draft(menu,upload,reason).ids(),null,null,false);
        var prepared = review(menu,upload);
        if (!prepared.review().issues().isEmpty() || prepared.evidence()==null || !prepared.review().validationId().equals(upload.validationId()))
            throw SafeFailure.conflict("EXCEL.STALE","파일이나 설정이 변경되었습니다. 다시 검증하세요.");
        return guard.changeObject(owner(menu)+":import",actor -> {
            var result = batch.save(actor,prepared.inputs(),prepared.evidence(),true,reason,submission,Boolean.TRUE.equals(upload.immediate()));
            var ids = result.saved().stream().map(value -> value.code()).toList();
            audit.record(actor,AuditEntry.of(AuditAction.IMPORT,menu,null,menu).reason(reason)
                    .linked(result.approval(),null,result.deployment()).summary("설정 양식 "+ids.size()+"개 저장"));
            return new Saved(ids,result.deployment(),result.approval(),result.pendingApproval());
        });
    }
}
