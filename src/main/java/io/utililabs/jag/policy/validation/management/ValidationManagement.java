package io.utililabs.jag.policy.validation.management;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.PolicyManagement;
import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValidationSample;
import io.utililabs.jag.policy.ValueItemDocument;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 단건 등록은 전용 화면에서 받은 내용만 검증한다. 신청·즉시 승인·동기화는 공통 저장기가 처리한다. */
public final class ValidationManagement extends PolicyManagement<@NonNull ValidationDocument> {
    /** 관리 노드의 저장·승인 경계만 공유하며 실행 중인 설정을 직접 교체하지 않는다. */
    public ValidationManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                               ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        super(ValidationDocument.TYPE,"값 검증 규칙",guard,authority,batch,submission,audit);
    }

    /** 입력 권한·변경 번호·세대를 대조한 뒤 DB 연결을 반환하고 가상 전문을 평가한다. */
    public ValidationSample.Result sample(ConfigurationChange<@NonNull ValidationDocument> change,ValidationSample sample) {
        if (sample==null) throw SafeFailure.invalid("sample","시험 입력이 필요합니다.");
        record Trial(Map<String,ValueItemDocument> items,String digest) {}
        var document=change.requiredDocument();
        var trial=guard.<Trial>readScoped(ValidationDocument.TYPE.menu()+":edit",actor->{
            var evidence=batch.inspectForm(actor,change);
            var active=authority.operating(actor);
            if (active.generation()!=evidence.generation()) throw SafeFailure.conflict();
            var items=new HashMap<String,ValueItemDocument>();
            for (var link:document.links()) {
                var item=active.find(ValueItemDocument.TYPE,link.code()).orElseThrow(SafeFailure::conflict);
                actor.requireObject(ValueItemDocument.TYPE.menu()+":view",item.id());
                items.put(item.code(),item.document());
            }
            return new Trial(Map.copyOf(items),evidence.checks().getFirst().digest());
        });
        try {
            return sample.evaluate(document,trial.items(),trial.digest());
        } catch (IllegalArgumentException invalid) {
            throw SafeFailure.invalid("sample","검증 조건과 샘플 입력의 형식·문자셋을 확인하세요.");
        }
    }

    /** 선택기는 이름과 업무 ID만 공개한다. 운영본의 규칙 내용과 추출 위치는 반환하지 않는다. */
    public record Option(String code,String name) {}

    /** 거래에는 사용 중인 같은 방향의 검증만, 규칙에는 검증 용도의 추출 항목만 선택할 수 있다. */
    public List<Option> options(boolean items,ValueItemDocument.Direction direction,String keyword) {
        if (keyword.length()>144) throw SafeFailure.invalid("keyword","검색어를 줄여 주세요.");
        String term=keyword.strip().toLowerCase(Locale.ROOT);
        return guard.<List<Option>>readScoped(items?ValidationDocument.TYPE.menu()+":edit":"apis:edit",actor->{
            var type=items?ValueItemDocument.TYPE:ValidationDocument.TYPE;
            var scope=actor.scope(type.menu()+":view");
            if (!scope.present()) return List.<Option>of();
            return authority.operating(actor).all(type).stream()
                    .filter(row->scope.allows(row.id()) && row.document().enabled())
                    .filter(row->switch (row.document()) {
                        case ValidationDocument rule -> rule.direction()==direction;
                        case ValueItemDocument field -> direction.name().equals(field.direction()) && field.purposes().contains("VALIDATE");
                        default -> false;
                    })
                    .filter(row->(row.code()+" "+row.document().name()).toLowerCase(Locale.ROOT).contains(term))
                    .sorted(java.util.Comparator.comparing(row->row.code())).limit(101)
                    .<Option>map(row->new Option(row.code(),row.document().name())).toList();
        });
    }
}
