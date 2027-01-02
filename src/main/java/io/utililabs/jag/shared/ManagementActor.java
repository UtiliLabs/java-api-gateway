package io.utililabs.jag.shared;

import java.util.Set;
import java.util.Map;
import java.util.UUID;

/**
 * 서버가 인증하고 권한을 다시 계산한 관리자다. 요청 본문의 사용자·역할 값으로는 만들지 않는다.
 * 실행 트랜잭션 안에서만 유효하며 보관하거나 다른 요청에 넘기지 않는다.
 *
 * @param userId 감사와 수정자 기록에 쓰는 내부 식별자
 * @param login 로그인 ID. 개인정보가 아닌 계정 코드다
 * @param sessionId 현재 세션
 * @param environment 설치 환경 코드
 * @param permissions 거부를 반영한 실효 권한 키({@code 메뉴 ID:행위})
 * @param correlation 요청 추적 값. 화면 오류와 감사 기록을 잇는다
 */
public record ManagementActor(UUID userId, String login, UUID sessionId, String environment,
                              Set<String> permissions, String correlation, Map<String, ObjectAccess> scopes) {
    /** 범위를 지정하지 않은 내부 호출은 명시된 전체 권한만 가진다. */
    public ManagementActor(UUID userId, String login, UUID sessionId, String environment,
                           Set<String> permissions, String correlation) {
        this(userId, login, sessionId, environment, permissions, correlation, Map.of());
    }

    /** 권한 집합을 바꿀 수 없게 복사한다. */
    public ManagementActor {
        permissions = Set.copyOf(permissions);
        scopes = Map.copyOf(scopes);
    }

    /** 개별 설정 권한이다. 다른 API의 전체 권한 검사에는 개별 허용을 쓰지 않는다. */
    public ObjectAccess scope(String permission) {
        return scopes.getOrDefault(permission, new ObjectAccess(can(permission), Set.of()));
    }

    /** 같은 대상의 조회와 요청 행위가 모두 허용되어야 한다. */
    public void requireObject(String permission, UUID object) {
        String view = permission.substring(0, permission.indexOf(':')) + ":view";
        if (!scope(view).allows(object) || !scope(permission).allows(object)) throw SafeFailure.forbidden();
    }

    /** 해당 행위를 할 수 있는지 확인한다. 역할 이름으로 판정하지 않는다. */
    public boolean can(String permission) {
        return permissions.contains(permission);
    }

    /** 권한이 없으면 대상 존재를 밝히지 않고 거절한다. */
    public void require(String permission) {
        if (!can(permission)) {
            throw SafeFailure.forbidden();
        }
    }
}
