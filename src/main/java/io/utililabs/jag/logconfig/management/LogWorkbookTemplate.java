package io.utililabs.jag.logconfig.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.logconfig.policy.*;
import io.utililabs.jag.logconfig.policy.DatabaseCapture.Capture;
import io.utililabs.jag.logconfig.policy.DatabaseCapture.Mode;
import io.utililabs.jag.logconfig.policy.LogPolicy.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 동일 메뉴의 두 탭을 META와 실제 DATA 열로 구분한다. 운영 공통값과 로그 원문을 양식에 넣지 않는다. */
public final class LogWorkbookTemplate implements SettingsTemplate<@NonNull LogPolicy> {
    private static final Column ID=new Column("id","예외 ID",25);
    private static final Column SCOPE=new Column("kind","대상 유형",17);
    private static final Column TARGET=new Column("targetId","대상 ID",28);
    private static final Set<String> KEYS=Set.of("id","kind","targetId");
    private static final Tab DB=new Tab("DATA","ADAPTER 또는 API 대상의 예외만 입력합니다. INHERIT는 항목별 환경 상속입니다.",
            List.<Column>of(ID,SCOPE,TARGET,new Column("requestMode","요청 저장 방식",20),
                    new Column("responseMode","응답 저장 방식",20),new Column("requestCapture","요청 수집 범위",20),
                    new Column("responseCapture","응답 수집 범위",20),new Column("retentionDays","보존 일수",14,true),
                    new Column("maxBytes","최대 크기(byte)",20,true)),
            List.of("LOG-ORD-001","API","TRX-ORD-0001","INHERIT","OFF","HEADER","NONE","7","1024"),
            KEYS,Set.of("retentionDays","maxBytes"));
    private static final Tab FILE=new Tab("DATA","NODE 또는 ADAPTER 대상의 레벨을 입력합니다. INHERIT는 직접 지정을 해제합니다.",
            List.<Column>of(ID,SCOPE,TARGET,new Column("level","설정 레벨",18)),
            List.of("FLOG-ORD-001","ADAPTER","ADH-0001","DEBUG"),KEYS,Set.of());
    private final Kind kind;
    private final LogExceptionQuery query;

    /** 로그 종류에 맞는 예외 양식과 검색 조건을 함께 조립한다. */
    public LogWorkbookTemplate(Kind kind,LogExceptionQuery query) { this.kind=kind;this.query=query; }

    @Override public ConfigurationType<@NonNull LogPolicy> type() { return LogPolicy.TYPE; }
    @Override public String workbookId() { return kind==Kind.DB ? type().menu() : "log-settings-file"; }
    @Override public String title() { return kind==Kind.DB ? "DB 로그 예외" : "파일 로그 예외"; }
    @Override public List<Tab> tabs() { return List.of(kind==Kind.DB ? DB : FILE); }

    @Override public List<Selection<@NonNull LogPolicy>> select(ManagementActor actor,ObjectAccess scope,
                                                      Map<String,List<String>> params,int limit) {
        return query.codes(actor,scope,kind,params,limit).stream().map(code->new Selection<>(type(),code)).toList();
    }

    @Override public @NonNull LogPolicy assemble(Row row,Map<String,List<Row>> children) {
        var scope=row.choice("kind",Scope.class);
        var target=row.required("targetId");
        if (scope==Scope.ENV || (kind==Kind.FILE ? scope==Scope.API : scope==Scope.NODE))
            throw row.error("kind","해당 유형에서 등록할 수 없는 예외 대상입니다.");
        if (kind==Kind.FILE)
            return new LogPolicy(kind,scope,target,true,null,null,null,row.choice("level",Level.class),null);
        var override=new DatabaseOverride(choice(row,"requestMode",Mode.class),choice(row,"responseMode",Mode.class),
                choice(row,"requestCapture",Capture.class),choice(row,"responseCapture",Capture.class),
                number(row,"retentionDays"),number(row,"maxBytes"));
        return new LogPolicy(kind,scope,target,true,null,null,override,null,null);
    }

    @Override public @NonNull LogPolicy mergeProtected(@NonNull LogPolicy incoming,@NonNull LogPolicy current) {
        return new LogPolicy(kind,incoming.scope(),incoming.target(),current.enabled(),null,null,
                incoming.override(),incoming.level(),null);
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull LogPolicy policy) {
        if (policy.kind()!=kind || policy.scope()==Scope.ENV) throw SafeFailure.forbidden();
        var row=new ArrayList<>(List.of(id,policy.scope().name(),policy.target()));
        if (kind==Kind.FILE) row.add(policy.level().name());
        else {
            var values=policy.override();
            row.addAll(List.of(text(values.requestMode()),text(values.responseMode()),text(values.requestCapture()),
                    text(values.responseCapture()),Objects.toString(values.retentionDays(),""),
                    Objects.toString(values.maxBytes(),"")));
        }
        return Map.of("DATA",List.of(List.copyOf(row)));
    }

    private static String text(Enum<?> value) { return value==null ? "INHERIT" : value.name(); }

    private static Integer number(Row row,String key) { return row.get(key).isEmpty() ? null : row.integer(key); }

    private static <E extends Enum<E>> @org.jspecify.annotations.Nullable E choice(Row row,String key,Class<E> type) {
        return "INHERIT".equals(row.get(key)) ? null : row.choice(key,type);
    }
}
