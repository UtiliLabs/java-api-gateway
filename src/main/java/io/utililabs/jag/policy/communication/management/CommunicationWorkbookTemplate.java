package io.utililabs.jag.policy.communication.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.communication.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 정책별 사용 항목과 단위를 세로로 배치한다. 주소·인증 비밀 대신 승인된 설정 ID만 기록한다. */
public final class CommunicationWorkbookTemplate implements SettingsTemplate<@NonNull CommunicationPolicy> {
    private static final @NonNull Column ID=new Column("id","정책 ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
            new Tab("DATA","유형은 TIMEOUT, HEALTH, CB, RETRY, ASYNC 중 하나입니다.",
                    List.<Column>of(ID,new Column("name","정책 이름",34),new Column("kind","유형",18),
                            new Column("enabled","사용 여부",14)),
                    List.of("HLC-ORD-001","주문 연결 점검","HEALTH","미사용"),Set.of("id","kind"),Set.of()),
            new Tab("TYPE_DETAIL","항목과 단위를 그대로 입력하세요. 선택값을 사용하지 않으면 해당 행을 제외하세요.",
                    List.<Column>of(ID,new Column("field","항목(단위)",32),new Column("value","설정값",52)),
                    List.of("HLC-ORD-001","확인 방식","NONE"),Set.of("id","field"),Set.of()));
    private final CommunicationQuery query;

    /** 양식 선택과 목록은 동일한 권한 필터를 적용한다. */
    public CommunicationWorkbookTemplate(CommunicationQuery query) { this.query=query; }

    @Override public ConfigurationType<@NonNull CommunicationPolicy> type() { return CommunicationPolicy.Kind.TIMEOUT.type(); }
    @Override public ConfigurationType<@NonNull CommunicationPolicy> typeFor(Row row) {
        return row.choice("kind",CommunicationPolicy.Kind.class).type();
    }
    @Override public String title() { return query.title(); }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public List<Selection<@NonNull CommunicationPolicy>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(row->new Selection<>(
                CommunicationPolicy.Kind.valueOf(row.kind()).type(),row.code())).toList();
    }

    @Override public @NonNull CommunicationPolicy assemble(Row parent,Map<String,List<Row>> children) {
        return new CommunicationSheet(parent,children.getOrDefault("TYPE_DETAIL",List.of())).assemble();
    }

    @Override public @NonNull CommunicationPolicy mergeProtected(@NonNull CommunicationPolicy input,@NonNull CommunicationPolicy current) {
        if (input instanceof TimeoutPolicy v && current instanceof TimeoutPolicy before && before.systemDefault())
            return new TimeoutPolicy(v.name(),v.enabled(),true,v.leaseMs(),v.connectMs(),v.tlsMs(),v.headerMs(),v.idleMs(),v.overallMs());
        return input;
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull CommunicationPolicy doc) {
        var rows=new ArrayList<List<String>>();
        java.util.function.BiConsumer<String,Object> add=(field,value)->{
            if (value!=null) rows.add(List.of(id,field,value.toString()));
        };
        switch (doc) {
            case TimeoutPolicy v -> {
                add.accept("풀 대기(ms)",v.leaseMs());
                add.accept("연결(ms)",v.connectMs());
                add.accept("TLS(ms)",v.tlsMs());
                add.accept("응답 헤더(ms)",v.headerMs());
                add.accept("유휴(ms)",v.idleMs());
                add.accept("전체 기한(ms)",v.overallMs());
            }
            case HealthPolicy v -> {
                add.accept("확인 방식",v.mode());
                add.accept("점검 주기(ms)",v.intervalMs());
                add.accept("점검 제한(ms)",v.timeoutMs());
                add.accept("연속 실패(회)",v.failures());
                add.accept("연속 성공(회)",v.successes());
                add.accept("점검 경로",v.path());
                add.accept("HTTP 메서드",v.method());
                if (v.statuses()!=null) add.accept("정상 코드",String.join(",",v.statuses().stream().map(String::valueOf).toList()));
            }
            case CircuitPolicy v -> {
                add.accept("관측 창(건)",v.windowCalls());
                add.accept("최소 표본(건)",v.minCalls());
                add.accept("실패율(%)",v.failurePercent());
                add.accept("느린 호출률(%)",v.slowPercent());
                add.accept("느린 호출(ms)",v.slowMs());
                add.accept("차단 시간(ms)",v.openMs());
                add.accept("회복 탐색(건)",v.probeCalls());
            }
            case RetryPolicy v -> {
                add.accept("재시도(회)",v.retries());
                add.accept("최초 대기(ms)",v.backoffMs());
                add.accept("전체 기한(ms)",v.deadlineMs());
            }
            case AsyncPolicy v -> {
                add.accept("큐 상한(건)",v.maxJobs());
                add.accept("동시 작업(건)",v.concurrency());
                add.accept("본문 상한(byte)",v.maxBodyBytes());
                add.accept("작업 기한(ms)",v.jobTtlMs());
                add.accept("결과 보존(ms)",v.resultTtlMs());
                add.accept("재시도(회)",v.retries());
                add.accept("최초 대기(ms)",v.backoffMs());
                add.accept("멱등 헤더 코드",v.idempotencyHeader());
                add.accept("멱등 항목 ID",v.idempotencyItem());
                add.accept("결과 조회",flag(v.polling()));
                var cb=v.callback();
                if (cb!=null) {
                    add.accept("Callback Adapter",cb.adapter());
                    add.accept("송신 통신 설정",cb.channel());
                    add.accept("Callback 경로",cb.path());
                    add.accept("인증 프로필",cb.authentication());
                    add.accept("전달 기한(ms)",cb.deadlineMs());
                    add.accept("전달 재시도(회)",cb.retries());
                    add.accept("전달 최초 대기(ms)",cb.backoffMs());
                }
            }
        }
        return Map.of("DATA",List.of(List.of(id,doc.name(),doc.typeKey().name(),flag(doc.enabled()))),
                "TYPE_DETAIL",List.copyOf(rows));
    }
}
