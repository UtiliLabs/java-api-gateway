package io.utililabs.jag.shared;

import java.util.function.Function;

/**
 * 모든 관리 API가 지나는 공통 실행 경계다. 구현은 관리자 모듈이 맡고 각 업무 모듈은 이 계약만 사용한다.
 * 인증 → 권한 키 재판정 → 업무 처리 → 감사를 한 트랜잭션에서 수행한다. Controller가 직접 트랜잭션을 열지 않는다.
 */
public interface ManagementGuard {
    /** 설정 목록·상세를 조회한다. 권한이 회수되면 결과를 돌려주지 않는다. */
    <T> T read(String permission, Function<ManagementActor, T> query);

    /** 여러 메뉴를 함께 조회할 때 사용자와 전체 객체 범위를 조회 전후에 다시 확인한다. */
    <T> T readScoped(String permission, Function<ManagementActor, T> query);

    /** 등록 대상별 조회 범위를 목록 쿼리에 전달한다. 집계보다 먼저 범위를 적용해야 한다. */
    <T> T readObjects(String permission, Function<ObjectActions, T> query);

    /**
     * 서버가 선택한 메뉴와 양식의 내려받기 권한을 조회 전과 전송 직전에 대조한다.
     * 조회 함수는 허용된 행만 읽어 완성본을 반환한다. 함수 안에서 응답 스트림에 쓰지 않는다.
     */
    <T> T download(String menu, boolean editable, boolean sensitive, Function<ObjectActions, T> query);

    /** 로그인 주체와 객체 범위가 필요한 보고서는 조회 전후 두 정보를 모두 대조한다. */
    <T> T report(String menu, Function<ManagementActor,T> query);

    /** 빈 등록 양식도 내려받기 동시 한도를 공유한다. 신규 등록에 필요한 전체 대상 권한을 검사한다. */
    <T> T registrationForm(String menu,Function<ManagementActor,T> query);

    /** 특정 대상의 변경이다. 호출자는 같은 트랜잭션에서 권위 ID를 조회하고 requireObject로 대조한다. */
    <T> T changeObject(String permission, Function<ManagementActor, T> command);

    /** 로그인만 확인한다. 메뉴 권한과 무관하게 모두가 읽는 표시 자료와 본인 정보에 쓴다. */
    <T> T signedIn(Function<ManagementActor, T> query);

    /** 대용량 이력을 조회한다. 사용자마다 동시에 두 건만 허용하고 실행 시간을 제한한다. */
    <T> T history(String permission, Function<ManagementActor, T> query);

    /** 이력 조회 한도와 전체 이력 권한을 유지하고 연결 대상별 접근 범위를 응답 직전 다시 확인한다. */
    <T> T scopedHistory(String permission, Function<ManagementActor, T> query);

    /** 변경을 수행한다. 권한 재확인·저장·감사가 함께 확정되거나 함께 취소된다. 거절은 별도로 감사에 남긴다. 권한이 null이면 본인 계정 작업이다. */
    <T> T change(String permission, Function<ManagementActor, T> command);

    /**
     * 본인의 현재 비밀번호를 다시 확인한 뒤 변경한다. 비용이 큰 비교는 DB 연결을 잡기 전에 끝낸다.
     * password는 비교 후 지운다. 권한이 null이면 본인 계정 작업이며 로그인만 확인한다.
     */
    <T> T confirmed(String permission, char[] password, Function<ManagementActor, T> command);

    /** 재인증 전과 쓰기 트랜잭션 안에서 객체 범위를 다시 읽는다. 대상별 판정은 같은 트랜잭션의 명령이 맡는다. */
    <T> T confirmedObject(String permission, char[] password, Function<ManagementActor, T> command);
}
