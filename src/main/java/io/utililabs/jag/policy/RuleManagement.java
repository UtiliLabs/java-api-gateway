package io.utililabs.jag.policy;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import io.utililabs.jag.shared.*;


/** 단건 등록은 전용 화면에서 받은 내용만 검증한다. 신청·즉시 승인·동기화는 공통 저장기가 처리한다. */
public abstract class RuleManagement<T extends ConfigurationDocument> extends ConfigurationPolicyService<T> {
    /** 관리 노드의 저장·승인 경계만 공유하며 실행 중인 설정을 직접 교체하지 않는다. */
    protected RuleManagement(ConfigurationType<T> type,String title,ValueItemDocument.Purpose purpose,ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                               ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        super(type,title,guard,authority,batch,submission,audit);
        this.type=type;
        this.purpose=purpose;
    }

    private final ConfigurationType<T> type;
    private final ValueItemDocument.Purpose purpose;

    /** 시험을 시작한 시점에 인가한 운영 항목과 검증 지문이다. */
    protected record Trial(Map<String,ValueItemDocument> items,String digest) {
        protected Trial { items=Map.copyOf(items); }
    }

    /** 입력 권한·변경 번호·세대를 대조한 뒤 DB 연결을 반환하고 가상 전문을 평가한다. */
    protected Trial inspect(ConfigurationChange<T> change) {
        var document=change.requiredDocument();
        return guard.<Trial>readScoped(type.menu()+":edit",actor->{
            var evidence=batch.inspectForm(actor,change);
            var active=authority.operating(actor);
            if (active.generation()!=evidence.generation()) throw SafeFailure.conflict();
            var items=new HashMap<String,ValueItemDocument>();
            for (var link:document.links()) {
                var item=active.find(ValueItemDocument.TYPE,link.code()).orElseThrow(SafeFailure::conflict);
                actor.requireObject(ValueItemDocument.TYPE.menu()+":view",item.id());
                items.put(item.code(),item.document());
            }
            return new Trial(items,evidence.checks().getFirst().digest());
        });
    }

    /** 선택기는 이름과 업무 ID만 공개한다. 운영본의 규칙 내용과 추출 위치는 반환하지 않는다. */
    public record Option(String code,String name) {}

    /** 거래에는 사용 중인 같은 방향의 규칙만, 규칙에는 허용 용도의 추출 항목만 선택할 수 있다. */
    public List<Option> options(boolean items,ValueItemDocument.Direction direction,String keyword) {
        if (keyword.length()>144) throw SafeFailure.invalid("keyword","검색어를 줄여 주세요.");
        String term=keyword.strip().toLowerCase(Locale.ROOT);
        return guard.<List<Option>>readScoped(items?type.menu()+":edit":"apis:edit",actor->{
            if (!items && type.kind()==ConfigurationKind.FORWARD && !actor.scope("apis:assign").present())
                return List.<Option>of();
            var selected=items?ValueItemDocument.TYPE:type;
            var scope=actor.scope(selected.menu()+":view");
            if (!scope.present()) return List.<Option>of();
            return authority.operating(actor).all(selected).stream()
                    .filter(row->scope.allows(row.id()) && row.document().enabled())
                    .filter(row->switch (row.document()) {
                        case ValidationDocument rule -> rule.direction()==direction;
                        case AssignmentDocument rule -> rule.direction()==direction;
                        case ValueItemDocument field -> direction.name().equals(field.direction()) && field.purposes().contains(purpose.name());
                        default -> false;
                    })
                    .filter(row->(row.code()+" "+row.document().name()).toLowerCase(Locale.ROOT).contains(term))
                    .sorted(java.util.Comparator.comparing(row->row.code())).limit(101)
                    .<Option>map(row->new Option(row.code(),row.document().name())).toList();
        });
    }
}
