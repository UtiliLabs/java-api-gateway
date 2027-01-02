package io.utililabs.jag.logconfig.policy;

import io.utililabs.jag.logconfig.policy.DatabaseCapture.Capture;
import io.utililabs.jag.logconfig.policy.DatabaseCapture.Mode;

/** 각 null은 해당 항목의 환경 설정을 따른다. 공통 정책 변경 때 과거 실효값을 예외로 고정하지 않는다. */
public record DatabaseOverride(Mode requestMode,Mode responseMode,Capture requestCapture,Capture responseCapture,
                               Integer retentionDays,Integer maxBytes) {
    /** 저장 가능한 절대 상한과 양수를 검증한다. 최소 이력과의 관계는 같은 세대의 공통 정책으로 검사한다. */
    public DatabaseOverride {
        if (retentionDays!=null && (retentionDays<1 || retentionDays>365)
                || maxBytes!=null && (maxBytes<1 || maxBytes>1048576))
            throw new IllegalArgumentException("예외 보존 기간 또는 수집 크기를 확인하세요.");
    }

    DatabaseCapture inherit(DatabaseCapture base) {
        return new DatabaseCapture(requestMode==null ? base.requestMode() : requestMode,
                responseMode==null ? base.responseMode() : responseMode,
                requestCapture==null ? base.requestCapture() : requestCapture,
                responseCapture==null ? base.responseCapture() : responseCapture);
    }
}
