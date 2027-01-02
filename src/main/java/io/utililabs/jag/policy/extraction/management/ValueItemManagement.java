package io.utililabs.jag.policy.extraction.management;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.PolicyManagement;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.ValueSample;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 단건 등록은 전용 화면에서 받은 내용만 검증한다. 신청·즉시 승인·동기화는 공통 저장기가 처리한다. */
public final class ValueItemManagement extends PolicyManagement<@NonNull ValueItemDocument> {
    /** 관리 노드의 저장·승인 경계만 공유하며 실행 중인 설정을 직접 교체하지 않는다. */
    public ValueItemManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                               ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        super(ValueItemDocument.TYPE,"값 추출 항목",guard,authority,batch,submission,audit);
    }

    /** 화면에서 편집 중인 설정만 시험하며 설정 저장·승인·외부 송신은 수행하지 않는다. */
    public ValueSample.Result sample(ConfigurationChange<@NonNull ValueItemDocument> change,ValueSample sample) {
        if (sample==null) throw SafeFailure.invalid("sample","시험할 입력을 확인하세요.");
        var evidence=guard.readScoped(ValueItemDocument.TYPE.menu()+":edit",actor->batch.inspectForm(actor,change));
        return sample.evaluate(change.requiredDocument(),evidence.checks().getFirst().digest());
    }

}
