package io.utililabs.jag.shared;

import java.util.UUID;

/** 예약 시각의 관리자 자격과 대상별 실효 권한을 현재 DB에서 읽는다. 대화형 세션을 발급하거나 복원하지 않는다. */
public interface ScheduledManagementAccess {
    /** 실행 트랜잭션 안에서만 유효하다. 권한 회수·계정 정지·인증 수단 초기화 시 거절한다. */
    ManagementActor resolve(UUID owner,String environment,UUID job);
}
