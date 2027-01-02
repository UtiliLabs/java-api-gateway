package io.utililabs.jag.operations.control;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.SettingsTemplate.Column;
import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.configuration.SettingsTemplate.Tab;
import io.utililabs.jag.configuration.WorkbookShape;
import io.utililabs.jag.operations.control.ControlTargets.Kind;
import io.utililabs.jag.operations.control.ControlTargets.Reference;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.*;

/** 검토용 점검 문서와 두 입력 시트 간 변환이다. 운영 상태·결정·긴급 명령은 입력할 수 없다. */
final class MaintenanceSheet implements WorkbookShape<MaintenanceDraft> {
    private static final DateTimeFormatter TIME=DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm",Locale.ROOT)
            .withResolverStyle(ResolverStyle.STRICT);
    private static final List<Tab> TABS=List.<Tab>of(
            new Tab("DATA","신규 통제 ID는 파일 내 연결 키입니다. 범위는 ALL·SRC·TGT·ENDPOINT·API 중 하나입니다.",
                    List.<Column>of(new Column("id","통제 ID",40),new Column("kind","대상 유형",16),
                            new Column("start","시작 일시",23),new Column("end","종료 일시",23),
                            new Column("zone","시간대 코드",22),new Column("reason","점검 사유",44),
                            new Column("mode","응답 방식",16),new Column("status","HTTP 코드",16,true),
                            new Column("contentType","본문 유형",17),new Column("charset","문자셋",16),
                            new Column("body","응답 본문",55)),
                    List.of("PLAN-01","TGT","2030-01-01 01:00","2030-01-01 02:00","ASIA_SEOUL",
                            "정기 점검","DEFAULT","","","",""),Set.of("id","kind"),
                    Set.of("status","contentType","charset","body")),
            new Tab("TARGET_REF","ALL은 비웁니다. 거래는 거래 ID만, 통신 설정은 Adapter ID와 설정 키를 입력합니다. ENDPOINT는 연결 서버 ID도 필요합니다.",
                    List.<Column>of(new Column("id","통제 ID",40),new Column("object","거래 또는 Adapter ID",32),
                            new Column("channel","통신 설정 키",36),new Column("endpoint","연결 서버 ID",42)),
                    List.of("PLAN-01","ADH-0010","ADH-0010-OUT01",""),
                    Set.of("id","object","channel","endpoint"),Set.of()));
    private final ConfigurationSnapshot base;
    private final ManagementActor actor;

    MaintenanceSheet(ConfigurationSnapshot base,ManagementActor actor) {
        this.base=base;
        this.actor=actor;
    }

    /** 양식의 메뉴 이름이다. */
    @Override public String title() { return "서비스 통제 관리"; }

    /** 공통 검사와 생성에 같은 열 목록을 준다. */
    @Override public List<Tab> tabs() { return TABS; }

    /** 사용자에게 허용된 업무 ID만 사용하고 내부 버전과 실행 이력을 제외한다. */
    @Override public Map<String,List<List<String>>> flatten(String id,MaintenanceDraft document) {
        var response=document.response();
        var parent=List.of(id,document.selection().kind().name(),TIME.format(document.start()),TIME.format(document.end()),
                document.zone(),document.reason(),response.mode().name(),Objects.toString(response.status(),""),
                Objects.toString(response.contentType(),""),Objects.toString(response.charset(),""),Objects.toString(response.body(),""));
        var children=new ArrayList<List<String>>();
        for (var target:document.selection().targets()) {
            boolean api=document.selection().kind()==Kind.API;
            if (!actor.scope(api?"apis:view":"adapters:view").allows(target.object())) throw SafeFailure.forbidden();
            String code=api ? base.find(TradeDocument.TYPE,target.object()).orElseThrow(SafeFailure::missing).code()
                    : base.find(AdapterDocument.TYPE,target.object()).orElseThrow(SafeFailure::missing).code();
            children.add(List.of(id,code,Objects.toString(target.channel(),""),Objects.toString(target.endpoint(),"")));
        }
        return Map.<String,List<List<String>>>of("DATA",List.<List<String>>of(parent),"TARGET_REF",children);
    }

    /** 같은 운영 세대에서 참조를 해석하고 권한 밖의 코드는 미등록 코드와 구분하지 않는다. */
    @Override public MaintenanceDraft assemble(Row parent,Map<String,List<Row>> children) {
        var kind=parent.choice("kind",Kind.class);
        var targets=new LinkedHashSet<Reference>();
        for (var row:children.getOrDefault("TARGET_REF",List.of())) {
            if (kind==Kind.ALL) throw row.error("id","전체 통제에는 대상 행을 넣지 마세요.");
            var ref=target(row,kind);
            if (!targets.add(ref)) throw row.error("object","같은 통제에 대상이 중복되었습니다.");
        }
        if (kind!=Kind.ALL && targets.isEmpty()) throw parent.error("kind","TARGET_REF 시트에 대상을 입력하세요.");
        var response=new ControlResponse(parent.choice("mode",ControlResponse.Mode.class),
                optional(parent,"status")==null?null:parent.integer("status"),optional(parent,"contentType"),
                optional(parent,"charset"),optional(parent,"body"));
        return new MaintenanceDraft(new ControlTargets(kind,List.copyOf(targets)),time(parent,"start"),
                time(parent,"end"),parent.required("zone"),parent.required("reason"),response);
    }

    private Reference target(Row row,Kind kind) {
        var code=row.required("object");
        var id=kind==Kind.API ? base.find(TradeDocument.TYPE,code).filter(t->actor.scope("apis:view").allows(t.id()))
                .orElseThrow(()->unknown(row)).id() : base.find(AdapterDocument.TYPE,code)
                .filter(t->actor.scope("adapters:view").allows(t.id())).orElseThrow(()->unknown(row)).id();
        UUID endpoint=null;
        var raw=optional(row,"endpoint");
        if (raw!=null) {
            try { endpoint=UUID.fromString(raw); }
            catch (IllegalArgumentException invalid) { throw row.error("endpoint","연결 서버 ID를 확인하세요."); }
            if (!endpoint.toString().equalsIgnoreCase(raw)) throw row.error("endpoint","연결 서버 ID를 확인하세요.");
        }
        var ref=new Reference(id,optional(row,"channel"),endpoint);
        if (!ref.matches(kind)) throw row.error("channel","유형에 맞는 통신 설정 키와 연결 서버 ID를 확인하세요.");
        return ref;
    }

    private static SafeFailure unknown(Row row) {
        return row.error("object","조회 가능한 운영 대상 ID를 입력하세요.");
    }

    private static String optional(Row row,String key) {
        return row.get(key).isBlank()?null:row.get(key);
    }

    private static LocalDateTime time(Row row,String key) {
        try { return LocalDateTime.parse(row.required(key),TIME); }
        catch (DateTimeParseException invalid) { throw row.error(key,"날짜와 시각을 yyyy-MM-dd HH:mm 형식으로 입력하세요."); }
    }
}
