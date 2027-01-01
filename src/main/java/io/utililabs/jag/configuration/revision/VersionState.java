package io.utililabs.jag.configuration.revision;

/** 설정 버전의 진행 단계다. 공통 코드 REVISION과 1:1이다. 적용 여부는 이 값이 아니라 현재 구성에 들어 있는지로 판단한다. */
public enum VersionState {
    /** 작성 중. */
    DRAFT,
    /** 검증을 마친 후보. */
    VALIDATED,
    /** 승인을 신청한 후보. */
    SUBMITTED,
    /** 적용할 수 있는 버전. 관리 메뉴는 저장과 함께 이 단계가 된다. */
    APPROVED,
    /** 반려된 후보. */
    REJECTED,
    /** 신청을 거두거나 적용을 취소한 후보. */
    WITHDRAWN
}
