package io.utililabs.jag.gateway.core;

import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.policy.assignment.AssignmentPlan;
import io.utililabs.jag.policy.response.ResponsePlans.Match;
import java.util.*;

/** 응답을 쓰기 전 한 번만 정책을 적용한다. 전송이 시작된 뒤에는 상태나 본문을 대체하지 않는다. */
final class ResponseDelivery {
    private static final Set<String> BODY_HEADERS=Set.of("content-type","content-length","content-encoding",
            "content-range","content-disposition","content-location","content-md5","content-language",
            "transfer-encoding","etag","digest","content-digest","repr-digest","last-modified","accept-ranges",
            "trailer","expires","cache-control");
    private static final Set<String> REQUIRED=Set.of("www-authenticate","allow","retry-after","proxy-authenticate",
            "location","content-range","upgrade");

    private ResponseDelivery() {}

    /** 자체 오류를 대상 응답으로 바꾸지 않는다. 변경 규칙이 실패해도 원래 오류 상태를 유지한다. */
    static StepResult gateway(ExchangeContext context) {
        var fallback=StepResult.reject(context.status);
        if (context.plan==null) return fallback;
        var match=context.plan.responses().gateway(context.error,context.status);
        if (match==null) return fallback;
        try {
            var headers=headers(context,match,fallback.headers(),fallback.headers());
            // 허용 목록으로 헤더를 거른 경우에도 자체 오류를 캐시에 남기지 않는다.
            var safe=new TreeMap<String,List<String>>(String.CASE_INSENSITIVE_ORDER);
            safe.putAll(headers);
            safe.putAll(fallback.headers());
            var result=replacement(context,match,safe);
            context.responsePolicyVersion=match.version();
            return result==null?new StepResult(context.status,safe,fallback.body()):result;
        } catch (IllegalArgumentException invalid) {
            return fallback;
        }
    }

    static Map<String,List<String>> headers(ExchangeContext context,Match match,Map<String,List<String>> original,
                                            Map<String,List<String>> assigned) {
        var output=assigned;
        if (match!=null && match.headers()!=null) {
            var receipt=context.receipt;
            var ids=new AssignmentPlan.Identifiers(receipt.correlation(),receipt.flow().value(),receipt.txId().toString());
            output=match.headers().applyHeaders(assigned,ids,context.plan.receiver().maxHeaderBytes());
        }
        if (output!=original) {
            requirePreserved(original,output);
        }
        return output;
    }

    // HTTP 클라이언트가 소문자 키를 주더라도 필수 헤더를 제거하거나 바꿀 수 없다.
    static void requirePreserved(Map<String,List<String>> original,Map<String,List<String>> output) {
        for (var entry:original.entrySet()) {
            String name=entry.getKey();
            if (REQUIRED.contains(name.toLowerCase(Locale.ROOT)) && !entry.getValue().equals(output.get(name)))
                throw new IllegalArgumentException("응답의 필수 헤더를 변경할 수 없습니다.");
        }
    }

    /** 헤더만 바꾸는 경우 null을 반환한다. 정상·파일·부분 응답은 원래 본문을 유지한다. */
    static StepResult replacement(ExchangeContext context,Match match,Map<String,List<String>> headers) {
        if (match==null || match.renderer()==null || context.status<400
                || "HEAD".equals(context.receipt.method()) || context.plan.trade().transfer()!=TradeDocument.Transfer.GENERAL)
            return null;
        var output=new TreeMap<String,List<String>>(String.CASE_INSENSITIVE_ORDER);
        for (var entry:headers.entrySet()) {
            var key=entry.getKey().toLowerCase(Locale.ROOT);
            if (key.equals("signature") || key.equals("signature-input") || key.equals("content-range")
                    || key.equals("content-disposition")) return null;
            if (!BODY_HEADERS.contains(key)) output.put(entry.getKey(),entry.getValue());
        }
        var body=match.renderer().render(context.receipt.correlation());
        if (body.length>context.plan.trade().responseBytes()) throw new IllegalArgumentException("오류 본문 상한 초과");
        output.put("Cache-Control",List.of("no-store"));
        output.put("Content-Type",List.of("application/json; charset=UTF-8"));
        output.put("Content-Language",List.of(match.language()));
        context.written=body.length;
        return new StepResult(context.status,output,out->out.write(body));
    }
}
