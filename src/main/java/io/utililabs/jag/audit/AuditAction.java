package io.utililabs.jag.audit;

/** 관리 작업 이력에 남기는 고정 행위다. 화면의 표시 이름은 공통 코드 AUDIT_ACTION이 정하며 상수 이름은 바꾸지 않는다. */
public enum AuditAction {
    /** 로그인 시도와 완료. */
    LOGIN,
    /** 본인이 끝낸 로그인. */
    LOGOUT,
    /** 비밀번호 변경·초기화. */
    PASSWORD,
    /** MFA 등록·교체·초기화. */
    MFA,
    /** 로그인 세션 강제 종료. */
    SESSION,
    /** 계정 잠금 해제. */
    UNLOCK,
    /** 설정·계정·메뉴의 등록과 수정. */
    SAVE,
    /** 사용 중지와 사용 재개. */
    STATUS,
    /** 삭제와 폐기. */
    DELETE,
    /** 권한 그룹의 메뉴·버튼 권한 변경. */
    PERMISSION,
    /** 승인 신청. */
    REQUEST,
    /** 신청 승인. */
    APPROVE,
    /** 신청 반려. */
    REJECT,
    /** 신청 회수. */
    WITHDRAW,
    /** 설정 적용. */
    SYNC_ALL,
    /** 이전 버전으로 되돌리기. */
    ROLLBACK,
    /** 인스턴스·통신 등 운영 명령. */
    OPERATE,
    /** 거래·작업 수동 실행과 재처리. */
    RUN,
    /** 엑셀 올리기와 설정 이관. */
    IMPORT,
    /** 기록이 필요한 조회. */
    VIEW,
    /** 마스킹된 원문 조회. */
    REVEAL,
    /** 엑셀 내려받기. */
    EXPORT,
    /** 설치 명령이 수행한 작업. */
    SETUP
}
