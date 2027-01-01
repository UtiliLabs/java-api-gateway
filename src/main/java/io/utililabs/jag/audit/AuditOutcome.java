package io.utililabs.jag.audit;

/** 관리 작업의 결과다. 공통 코드 AUDIT_RESULT와 같은 이름을 쓴다. */
public enum AuditOutcome {
    /** 변경과 기록이 함께 확정됨. */
    SUCCESS,
    /** 입력·상태·인증 실패로 변경되지 않음. */
    FAIL,
    /** 권한이 없어 거절됨. */
    DENIED
}
