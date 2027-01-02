package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.assignment.AssignmentPlan;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 관리·업무 전용 기동에서 같은 등록 항목과 값 설정 계획을 확인한다. 불변 프로그램만 다음 세대에 전달한다. */
public final class AssignmentPlans implements SnapshotContributor<AssignmentPlans.Compiled> {
    /** 같은 승인 버전에서 추출 계획과 규칙을 고정한다. */
    public record Bound(PolicyInputs inputs,AssignmentPlan rules) {
        /** 입력 항목이나 목적지 중 어느 한쪽만 본문을 써도 제한된 사전 수집이 필요하다. */
        public boolean needsBody() { return inputs.needsBody() || rules.writesBody(); }

        /** 오류 정책에서 지정한 헤더 규칙은 본문을 수집하지 않는다. */
        public Map<String,List<String>> applyHeaders(Map<String,List<String>> headers,AssignmentPlan.Identifiers ids,long limit) {
            if (needsBody()) throw new IllegalArgumentException("응답 헤더 규칙에는 본문 항목을 사용할 수 없습니다.");
            return apply(new RequestValueReader(headers,null),headers,null,ids,limit,0).headers();
        }

        AssignmentPlan.Result apply(RequestValueReader input,Map<String,List<String>> headers,byte[] bytes,
                AssignmentPlan.Identifiers ids,long headerLimit,long bodyLimit) {
            return rules.apply(headers,bytes,inputs.extract(input,null),ids,input::writableJson,headerLimit,
                    (int)Math.min(bodyLimit,RequestTracePlan.MAX_BODY_BYTES));
        }

        /** 관리 시험과 실제 적용에서 동일한 프로그램을 생성한다. */
        public static Bound compile(AssignmentDocument document,Map<String,ValueItemDocument> items) {
            return new Bound(new PolicyInputs(document,items),new AssignmentPlan(document,items));
        }
    }

    /** 등록 항목의 방향이나 값 설정 허용 여부가 바뀌면 사용 중인 계획도 재검증한다. */
    public record Compiled(Map<String,Bound> plans) {
        public Compiled { plans=Map.copyOf(plans); }
    }

    @Override public Class<@NonNull Compiled> part() { return Compiled.class; }

    @Override public Compiled contribute(SnapshotDraft draft) {
        var previous=draft.previous(Compiled.class).map(Compiled::plans).orElse(Map.of());
        var plans=new HashMap<String,Bound>();
        for (var item:draft.all(AssignmentDocument.TYPE)) {
            var document=item.document();
            var existing=previous.get(item.code());
            if (existing!=null && !draft.affected(item)) {
                plans.put(item.code(),existing);
                continue;
            }
            var items=new HashMap<String,ValueItemDocument>();
            for (var link:document.links())
                draft.find(ValueItemDocument.TYPE,link.code()).ifPresent(ref->items.put(link.code(),ref.document()));
            try {
                var plan=Bound.compile(document,items);
                if (document.enabled()) plans.put(item.code(),plan);
            } catch (IllegalArgumentException error) {
                draft.reject(item,error.getMessage());
            }
        }
        return new Compiled(plans);
    }
}
