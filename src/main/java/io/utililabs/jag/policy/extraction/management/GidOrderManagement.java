package io.utililabs.jag.policy.extraction.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.policy.GidOrderDocument;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.ValueSample;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 공통 순서의 후보·운영본과 추출 항목의 조회 범위를 함께 확인한다. */
public final class GidOrderManagement implements ConfigurationImportRule<@NonNull GidOrderDocument> {
    private static final String MENU=GidOrderDocument.TYPE.menu();
    private final ManagementGuard guard;
    private final ReleaseReader reader;
    private final ConfigurationAuthority authority;
    private final ConfigurationBatch batch;
    private final ConfigurationBatch.Submission submission;

    /** 기존 저장·결재·동기화 트랜잭션을 사용한다. */
    public GidOrderManagement(ManagementGuard guard,ReleaseReader reader,ConfigurationAuthority authority,
                              ConfigurationBatch batch,ConfigurationBatch.Submission submission) {
        this.guard=guard;
        this.reader=reader;
        this.authority=authority;
        this.batch=batch;
        this.submission=submission;
    }

    /** 참조할 수 있는 운영 항목의 표시값이다. 추출 위치·예시·원문은 반환하지 않는다. */
    public record Option(String code,String name) {}
    /** 미등록 상태의 변경 번호는 null이다. */
    public record Detail(String code,Long revision,Long appliedRevision,GidOrderDocument document,List<Option> choices,
                         boolean edit,boolean sync) {}

    @Override public ConfigurationType<@NonNull GidOrderDocument> type() { return GidOrderDocument.TYPE; }

    /** 단건 및 이관 자료가 다른 이름으로 두 번째 공통 순서를 만들지 못하게 한다. */
    @Override public void check(ManagementActor actor,String code,@NonNull GidOrderDocument document,
                                ConfigurationItem<@NonNull GidOrderDocument> before) {
        if (!TraceBinding.DEFAULT_ORDER.equals(code)) throw SafeFailure.invalid("code","GID 설정 키를 확인하세요.");
        var active=authority.operating(actor);
        if (before!=null) requireVisible(actor,active,before.document());
        active.find(type(),code).ifPresent(item->requireVisible(actor,active,item.document()));
        requireVisible(actor,active,document);
    }

    private static void requireVisible(ManagementActor actor,ConfigurationSnapshot active,GidOrderDocument order) {
        for (var entry:order.entries()) {
            var target=active.find(ValueItemDocument.TYPE,entry.item()).orElseThrow(SafeFailure::forbidden);
            actor.requireObject(MENU+":view",target.id());
            if (!target.document().gidCandidate()) throw SafeFailure.invalid("entries","사용 가능한 요청 항목을 선택하세요.");
        }
    }

    /** 일부 후보를 숨긴 채 저장하면 누락되므로 기존 연결을 한 건이라도 볼 수 없으면 열지 않는다. */
    public Detail detail() {
        return guard.readScoped(MENU+":view",actor->{
            var active=authority.operating(actor);
            var latest=reader.latest(actor.environment(),type(),TraceBinding.DEFAULT_ORDER).orElse(null);
            var id=latest==null?null:latest.id();
            actor.requireObject(MENU+":view",id);
            var order=latest==null?new GidOrderDocument(List.of()):latest.document();
            requireVisible(actor,active,order);
            var applied=active.find(type(),TraceBinding.DEFAULT_ORDER);
            applied.ifPresent(item->requireVisible(actor,active,item.document()));
            var scope=actor.scope(MENU+":view");
            var options=active.all(ValueItemDocument.TYPE).stream()
                    .filter(item->scope.allows(item.id()) && item.document().gidCandidate())
                    .<Option>map(item->new Option(item.code(),item.document().name())).sorted(Comparator.comparing(option->option.code())).toList();
            return new Detail(TraceBinding.DEFAULT_ORDER,latest==null?null:latest.revision(),applied.map(item->item.revision()).orElse(null),order,
                    options,actor.scope(MENU+":edit").allows(id) && actor.scope(MENU+":request").allows(id),
                    latest!=null && actor.scope(MENU+":sync").allows(id));
        });
    }

    /** 권한과 참조를 검사한 동일 운영 세대의 설정만 가져와 관리 트랜잭션 밖에서 가상 입력을 해석한다. */
    public ValueSample.Result sample(ConfigurationChange<@NonNull GidOrderDocument> change,ValueSample sample) {
        if (sample==null) throw SafeFailure.invalid("sample","시험할 입력을 확인하세요.");
        record Trial(Map<String,ValueItemDocument> items,String digest) {}
        var order=change.requiredDocument();
        var trial=guard.<Trial>readScoped(MENU+":edit",actor->{
            var evidence=batch.inspectForm(actor,change);
            var active=authority.operating(actor);
            if (active.generation()!=evidence.generation()) throw SafeFailure.conflict();
            var items=new HashMap<String,ValueItemDocument>();
            for (var entry:order.entries()) {
                var item=active.find(ValueItemDocument.TYPE,entry.item()).orElseThrow(SafeFailure::conflict);
                actor.requireObject(MENU+":view",item.id());
                items.put(entry.item(),item.document());
            }
            return new Trial(Map.copyOf(items),evidence.checks().getFirst().digest());
        });
        return sample.evaluateGids(order,trial.items(),trial.digest());
    }

    /** 같은 세대에서 순서·사용 상태·참조·결재 조건을 확인한다. */
    public ConfigurationBatch.Evidence validate(ConfigurationChange<@NonNull GidOrderDocument> change) {
        return guard.readScoped(MENU+":edit",actor->batch.validateForm(actor,change));
    }

    /** 서버가 발급한 검증 자료와 일치하는 입력만 승인 흐름으로 전달한다. */
    public ConfigurationBatch.Result save(ConfigurationChange<@NonNull GidOrderDocument> change,
            ConfigurationBatch.Evidence evidence,String reason,boolean immediate) {
        return guard.changeObject(MENU+":edit",actor->batch.saveForm(actor,change,evidence,reason,submission,immediate));
    }
}
