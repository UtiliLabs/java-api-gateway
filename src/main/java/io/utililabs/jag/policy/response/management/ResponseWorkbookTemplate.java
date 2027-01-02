package io.utililabs.jag.policy.response.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.response.*;
import io.utililabs.jag.policy.response.ResponseDocument.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;
import static io.utililabs.jag.policy.RuleSheet.*;

/** 정책과 오류 메시지는 같은 업무 목록을 사용하되 서로 다른 종류로 원자 저장한다. */
public final class ResponseWorkbookTemplate implements SettingsTemplate<@NonNull ResponseSetting> {
    private static final @NonNull Column ID=new Column("id","정책 ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","CODE는 범위와 MAPPING, MESSAGE는 MESSAGE 시트를 입력하세요. TGT는 거래·Adapter·통신 설정이 모두 필요합니다.",
                List.<Column>of(ID,new Column("type","유형",15),new Column("name","정책 이름",36),
                        new Column("enabled","사용 여부",14),new Column("scope","적용 범위",16),
                        new Column("trade","거래 코드",26),new Column("adapter","Adapter ID",25),
                        new Column("channel","통신 설정 키",26)),
                List.of("RSP-ORD-001","CODE","주문 응답","사용","API","TRX-ORD-0001","",""),
                Set.of("id","type"),Set.of("scope","trade","adapter","channel")),
        new Tab("MAPPING","TARGET은 대상의 HTTP 코드, GATEWAY는 자체 오류 코드입니다. 본문과 헤더 정책이 없으면 원본을 유지합니다.",
                List.<Column>of(ID,new Column("order","순서",12,true),new Column("stage","오류 발생 위치",21),
                        new Column("original","원본 코드",25),new Column("status","최종 코드",15,true),
                        new Column("internal","내부 코드",26),new Column("message","메시지",46),
                        new Column("messageId","오류 메시지 ID",26),new Column("headerPolicy","응답 헤더 정책 ID",28)),
                List.of("RSP-ORD-001","1","TARGET","201","200","ORDER.OK","정상 처리","",""),
                Set.of("id","order"),Set.of("messageId","headerPolicy")),
        new Tab("MESSAGE","오류 메시지는 ID당 한 행입니다. 사용한 변수만 쉼표로 구분합니다.",
                List.<Column>of(ID,new Column("internal","내부 코드",26),new Column("language","언어",15),
                        new Column("status","HTTP 상태",16,true),new Column("template","메시지 템플릿",54),
                        new Column("variables","허용 변수",24)),
                List.of("MSG-ORD-001","ORDER.ERROR","KO_KR","502","거래 {tid}의 응답을 확인하세요.","tid"),
                Set.of("id"),Set.of("variables"),List.of("id")));

    private final ResponseQuery query;
    /** 보고서·수정 파일 모두 같은 메뉴 범위를 사용한다. */
    public ResponseWorkbookTemplate(ResponseQuery query) { this.query=query; }

    @Override public ConfigurationType<@NonNull ResponseSetting> type() { return ResponseSetting.CODE; }
    @Override public ConfigurationType<@NonNull ResponseSetting> typeFor(Row row) {
        return switch (row.required("type")) {
            case "CODE" -> ResponseSetting.CODE;
            case "MESSAGE" -> ResponseSetting.MESSAGE;
            default -> throw row.error("type","CODE 또는 MESSAGE를 입력하세요.");
        };
    }
    @Override public String title() { return query.title(); }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public List<Selection<@NonNull ResponseSetting>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(row->new Selection<>(
                "MESSAGE".equals(row.kind())?ResponseSetting.MESSAGE:ResponseSetting.CODE,row.code())).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull ResponseSetting doc) {
        if (doc instanceof ErrorMessageDocument msg) {
            return Map.of("DATA",List.of(List.of(id,"MESSAGE",msg.name(),flag(msg.enabled()),"","","","")),
                    "MESSAGE",List.of(List.of(id,msg.internal(),msg.language(),text(msg.status()),
                            msg.template(),String.join(",",msg.variables()))));
        }
        var policy=(ResponseDocument)doc;
        var rows=new ArrayList<List<String>>();
        for (var entry:policy.mappings())
            rows.add(List.of(id,text(rows.size()+1),entry.stage().name(),entry.original(),text(entry.status()),
                    entry.internal(),entry.message(),text(entry.messageId()),text(entry.headerPolicy())));
        return Map.<String,List<List<String>>>of("DATA",List.of(List.of(id,"CODE",doc.name(),flag(doc.enabled()),
                policy.scope().name(),text(policy.trade()),text(policy.adapter()),text(policy.channel()))),
                "MAPPING",List.copyOf(rows));
    }

    private static String text(Object value) { return Objects.toString(value,""); }

    @Override public @NonNull ResponseSetting assemble(Row parent,Map<String,List<Row>> children) {
        var messages=children.getOrDefault("MESSAGE",List.of());
        var mappings=children.getOrDefault("MAPPING",List.of());
        if (typeFor(parent)==ResponseSetting.MESSAGE) {
            empty(parent,"scope","trade","adapter","channel");
            if (messages.size()!=1 || !mappings.isEmpty()) throw parent.error("id","MESSAGE 시트 한 행만 입력하세요.");
            var row=messages.getFirst();
            var variables=row.get("variables").isEmpty()?List.<String>of():
                    Arrays.stream(row.get("variables").split(",",-1)).map(v->v.strip()).toList();
            return new ErrorMessageDocument(parent.required("name"),parent.flag("enabled"),row.required("internal"),
                    row.required("language"),row.integer("status"),
                    row.required("template"),variables);
        }
        if (!messages.isEmpty() || mappings.isEmpty()) throw parent.error("id","MAPPING에만 매핑을 입력하세요.");
        var rules=new ArrayList<Mapping>();
        for (var row:ordered(mappings,"order")) {
            rules.add(new Mapping(row.choice("stage",Stage.class),row.required("original"),row.integer("status"),
                    row.required("internal"),row.required("message"),optional(row,"messageId"),optional(row,"headerPolicy")));
        }
        return new ResponseDocument(parent.required("name"),parent.flag("enabled"),parent.choice("scope",Scope.class),
                optional(parent,"trade"),optional(parent,"adapter"),optional(parent,"channel"),rules);
    }
}
