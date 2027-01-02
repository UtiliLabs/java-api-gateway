package io.utililabs.jag.policy;

import com.fasterxml.jackson.annotation.JsonProperty;
import io.utililabs.jag.configuration.*;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 환경 공통 GID 후보 순서다. 비활성 후보도 연결을 유지하며 제거해야 참조가 풀린다. */
public record GidOrderDocument(List<Entry> entries) implements ConfigurationDocument {
    /** 값 추출 관리의 편집·승인·동기화 권한을 공유한다. */
    public static final ConfigurationType<@NonNull GidOrderDocument> TYPE=new ConfigurationType<>(
            ConfigurationKind.GID_ORDER,ValueItemDocument.TYPE.menu(),GidOrderDocument.class,1,true,true);

    /** 순서는 배열 위치로 관리한다. 실제 값과 전문을 설정에 저장하지 않는다. */
    public record Entry(String item,boolean enabled) {}

    /** 자동 발급은 명시적인 후보로 저장하지 않는다. */
    public GidOrderDocument {
        if (entries==null) throw new IllegalArgumentException("GID 후보 순서를 확인하세요.");
        var seen=new HashSet<String>();
        for (var entry:entries) {
            if (entry==null || entry.item()==null || !seen.add(entry.item().toUpperCase(Locale.ROOT)))
                throw new IllegalArgumentException("GID 후보가 비었거나 중복되었습니다.");
            ConfigurationCode.require(entry.item());
        }
        entries=List.copyOf(entries);
    }

    // 공통 결재·적용 목록은 버전 JSON의 표시 필드를 직접 읽는다.
    @JsonProperty(value="name",access=JsonProperty.Access.READ_ONLY)
    @Override public String name() { return "GID 후보 순서"; }
    @JsonProperty(value="enabled",access=JsonProperty.Access.READ_ONLY)
    @Override public boolean enabled() { return true; }

    @Override public List<ConfigurationLink> links() {
        var refs=new ArrayList<ConfigurationLink>();
        for (var entry:entries)
            refs.add(new ConfigurationLink("GID_CANDIDATE",Integer.toString(refs.size()),ConfigurationKind.VALUE_ITEM,entry.item(),"GID"));
        return List.copyOf(refs);
    }

    /** 거래가 하나도 없는 환경에서도 후보 적용 전에 활성 상태·방향·허용 용도를 검증한다. */
    public static List<TraceBinding> resolve(SnapshotDraft draft) {
        var result=new ArrayList<TraceBinding>();
        for (var order:draft.all(TYPE)) {
            if (!TraceBinding.DEFAULT_ORDER.equals(order.code())) {
                draft.reject(order,"환경 공통 GID 순서는 한 개만 등록할 수 있습니다.");
                continue;
            }
            for (var entry:order.document().entries()) {
                var item=draft.find(ValueItemDocument.TYPE,entry.item()).orElse(null);
                if (item==null || !item.document().gidCandidate()) {
                    draft.reject(order,"활성 요청 항목의 거래 ID 허용 용도와 보호 여부를 확인하세요.");
                    continue;
                }
                if (entry.enabled()) result.add(new TraceBinding(entry.item(),TraceBinding.Field.GID,TraceBinding.Storage.PLAIN));
            }
        }
        return List.copyOf(result);
    }
}
