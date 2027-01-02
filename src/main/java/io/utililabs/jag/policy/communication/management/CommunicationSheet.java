package io.utililabs.jag.policy.communication.management;

import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.policy.communication.*;
import java.util.*;

/** 한 정책의 상세 행에서 해당 유형이 사용하는 필드만 소비한다. 다른 유형의 값이 남으면 파일을 거절한다. */
final class CommunicationSheet {
    private final Map<String,Row> fields=new LinkedHashMap<>();
    private final Row parent;

    CommunicationSheet(Row parent,List<Row> rows) {
        this.parent=parent;
        for (var row:rows) {
            if (fields.putIfAbsent(row.required("field"),row)!=null)
                throw row.error("field","같은 정책의 항목을 중복 입력할 수 없습니다.");
        }
    }

    @org.jspecify.annotations.NonNull CommunicationPolicy assemble() {
        var name=parent.required("name");
        var enabled=parent.flag("enabled");
        CommunicationPolicy doc=switch (parent.choice("kind",CommunicationPolicy.Kind.class)) {
            case TIMEOUT -> new TimeoutPolicy(name,enabled,false,number("풀 대기(ms)"),number("연결(ms)"),
                    number("TLS(ms)"),number("응답 헤더(ms)"),number("유휴(ms)"),number("전체 기한(ms)"));
            case HEALTH -> health(name,enabled);
            case CB -> new CircuitPolicy(name,enabled,number("관측 창(건)"),number("최소 표본(건)"),
                    number("실패율(%)"),number("느린 호출률(%)"),number("느린 호출(ms)"),
                    number("차단 시간(ms)"),number("회복 탐색(건)"));
            case RETRY -> new RetryPolicy(name,enabled,number("재시도(회)"),optionalNumber("최초 대기(ms)"),number("전체 기한(ms)"));
            case ASYNC -> async(name,enabled);
        };
        if (!fields.isEmpty()) throw fields.values().iterator().next().error("field","정책 유형과 항목 이름·단위를 확인하세요.");
        return Objects.requireNonNull(doc);
    }

    private HealthPolicy health(String name,boolean enabled) {
        var mode=field("확인 방식").choice("value",HealthPolicy.Mode.class);
        var method=mode==HealthPolicy.Mode.HTTP?field("HTTP 메서드").choice("value",HealthPolicy.Method.class):null;
        List<Integer> codes=null;
        if (mode==HealthPolicy.Mode.HTTP) {
            var row=field("정상 코드");
            try { codes=Arrays.stream(row.required("value").split(",",-1)).map(s->Integer.valueOf(s.strip())).toList(); }
            catch (NumberFormatException invalid) { throw row.error("value","HTTP 상태를 쉼표로 구분하세요."); }
        }
        return new HealthPolicy(name,enabled,mode,optionalNumber("점검 주기(ms)"),optionalNumber("점검 제한(ms)"),
                optionalNumber("연속 실패(회)"),optionalNumber("연속 성공(회)"),optional("점검 경로"),method,codes);
    }

    private AsyncPolicy async(String name,boolean enabled) {
        var callback=fields.containsKey("Callback Adapter")?new AsyncPolicy.Callback(text("Callback Adapter"),
                text("송신 통신 설정"),text("Callback 경로"),text("인증 프로필"),number("전달 기한(ms)"),
                number("전달 재시도(회)"),optionalNumber("전달 최초 대기(ms)")):null;
        return new AsyncPolicy(name,enabled,number("큐 상한(건)"),number("동시 작업(건)"),field("본문 상한(byte)").bytes("value"),
                number("작업 기한(ms)"),duration("결과 보존(ms)"),number("재시도(회)"),optionalNumber("최초 대기(ms)"),
                optional("멱등 헤더 코드"),optional("멱등 항목 ID"),field("결과 조회").flag("value"),callback);
    }

    private Row field(String name) {
        var row=fields.remove(name);
        if (row==null) throw parent.error("id","TYPE_DETAIL에서 "+name+" 항목을 입력하세요.");
        return row;
    }

    private long duration(String name) {
        var row=field(name);
        try { return Long.parseLong(row.required("value")); }
        catch (NumberFormatException invalid) { throw row.error("value","밀리초 단위의 정수를 입력하세요."); }
    }

    private String text(String name) { return field(name).required("value"); }
    private String optional(String name) { return fields.containsKey(name)?text(name):null; }
    private int number(String name) { return field(name).integer("value"); }
    private Integer optionalNumber(String name) { return fields.containsKey(name)?number(name):null; }
}
