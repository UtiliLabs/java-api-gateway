package io.utililabs.jag.policy;

import io.utililabs.jag.policy.assignment.AssignmentPlan;
import io.utililabs.jag.shared.SafeFailure;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** 운영 거래와 분리된 가상 전문만 사용한다. 실제 송신·채번·저장 없이 전달 전후를 비교한다. */
public record AssignmentSample(ValueSample sample,String tid,String gid,String uid) {
    /** 사용자가 입력한 원문은 다시 보내지 않는다. 보호 항목이 있으면 결과 원문도 반환하지 않는다. */
    public record Result(String digest,Map<String,List<String>> headers,String body,boolean changed,boolean masked) {
        @Override public String toString() { return "값 설정 시험 결과"; }
    }

    /** 요청받은 ID만 사용하므로 선택한 출처가 비었을 때 실제 동작과 동일하게 실패한다. */
    public Result evaluate(AssignmentDocument document,Map<String,ValueItemDocument> items,String digest) {
        if (sample==null) throw SafeFailure.invalid("sample","시험 전문을 입력하세요.");
        var plan=AssignmentPlans.Bound.compile(document,items);
        var headers=sample.parseHeaders();
        var body=sample.encode();
        byte[] output=null;
        try {
            var input=new RequestValueReader(headers,body);
            var ids=new AssignmentPlan.Identifiers(id(tid),id(gid),id(uid));
            var result=plan.apply(input,headers,body,ids,RequestTracePlan.MAX_BODY_BYTES,RequestTracePlan.MAX_BODY_BYTES);
            output=result.body();
            boolean masked=items.values().stream().anyMatch(item->item.secret());
            return new Result(digest,masked?Map.of():result.headers(),masked || output==body?null:
                    new String(output,StandardCharsets.UTF_8),!Arrays.equals(body,output),masked);
        } finally {
            if (body!=null) Arrays.fill(body,(byte)0);
            if (output!=null && output!=body) Arrays.fill(output,(byte)0);
        }
    }

    private static String id(String value) {
        if (value==null || value.isBlank()) return null;
        if (value.length()>100 || value.codePoints().anyMatch(Character::isISOControl))
            throw SafeFailure.invalid("sample","시험 식별자 길이와 입력 문자를 확인하세요.");
        return value;
    }

    @Override public String toString() { return "값 설정 시험"; }
}
