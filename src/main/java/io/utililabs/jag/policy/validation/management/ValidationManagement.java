package io.utililabs.jag.policy.validation.management;

import io.utililabs.jag.audit.*;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.RuleManagement;
import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValidationSample;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 단건 등록은 전용 화면에서 받은 내용만 검증한다. 신청·즉시 승인·동기화는 공통 저장기가 처리한다. */
public final class ValidationManagement extends RuleManagement<@NonNull ValidationDocument> {
    /** 관리 노드의 저장·승인 경계만 공유하며 실행 중인 설정을 직접 교체하지 않는다. */
    public ValidationManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                               ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        super(ValidationDocument.TYPE,"값 검증 규칙",ValueItemDocument.Purpose.VALIDATE,guard,authority,batch,submission,audit);
    }

    /** 입력 권한·변경 번호·세대를 대조한 뒤 DB 연결을 반환하고 가상 전문을 평가한다. */
    public ValidationSample.Result sample(ConfigurationChange<@NonNull ValidationDocument> change,ValidationSample sample) {
        if (sample==null) throw SafeFailure.invalid("sample","시험 입력이 필요합니다.");
        var trial=inspect(change);
        try {
            return sample.evaluate(change.requiredDocument(),trial.items(),trial.digest());
        } catch (IllegalArgumentException invalid) {
            throw SafeFailure.invalid("sample","검증 조건과 샘플 입력의 형식·문자셋을 확인하세요.");
        }
    }
}
