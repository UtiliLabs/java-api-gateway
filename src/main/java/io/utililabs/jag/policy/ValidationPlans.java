package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.validation.ValidationPlan;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 관리·업무 전용 기동에서 같은 등록 항목과 검증 계획을 확인한다. 불변 프로그램만 다음 세대에 전달한다. */
public final class ValidationPlans implements SnapshotContributor<ValidationPlans.Compiled> {
    /** 같은 승인 버전에서 추출 계획과 규칙을 고정한다. */
    public record Bound(ValidationInputs inputs,ValidationPlan rules) {
        /** 원문이나 식을 오류로 내보내지 않는다. 반환값이 null일 때만 검증을 통과한다. */
        public String failure(Map<String,List<String>> headers,byte[] bytes,String client,Map<String,String> claims) {
            return failure(new RequestValueReader(headers,bytes,client,claims));
        }

        String failure(RequestValueReader input) {
            try {
                var values=inputs.extract(input,null);
                if (values.invalidItem()!=null) return "VALUE_EXTRACTION";
                var failure=rules.firstFailure(values);
                return failure==null?null:failure.code();
            } catch (IllegalArgumentException invalid) {
                return "VALUE_EVALUATION";
            }
        }

        /** 관리 시험과 실제 적용에서 동일한 프로그램을 생성한다. */
        public static Bound compile(ValidationDocument document,Map<String,ValueItemDocument> items) {
            return new Bound(new ValidationInputs(document,items),ValidationPlan.compile(document));
        }
    }

    /** 등록 항목의 방향이나 검증 허용 여부가 바뀌면 사용 중인 계획도 재검증한다. */
    public record Compiled(Map<String,Bound> plans) {
        public Compiled { plans=Map.copyOf(plans); }
    }

    @Override public Class<@NonNull Compiled> part() { return Compiled.class; }

    @Override public Compiled contribute(SnapshotDraft draft) {
        var previous=draft.previous(Compiled.class).map(Compiled::plans).orElse(Map.of());
        var plans=new HashMap<String,Bound>();
        for (var item:draft.all(ValidationDocument.TYPE)) {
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
