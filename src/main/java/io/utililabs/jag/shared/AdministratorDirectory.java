package io.utililabs.jag.shared;

import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * 목록과 이력에 관리자를 '이름 (로그인 ID)'로 표시하기 위한 조회 경계다. 개인정보 복호화는 구현이 맡는다.
 * 삭제된 계정도 과거 기록의 행위자로 찾을 수 있어야 한다. 권한 판정에는 사용하지 않는다.
 */
public interface AdministratorDirectory {
    /** 식별자별 표시 이름. 찾지 못한 식별자는 결과에서 빠진다. 호출자가 한 페이지 이내로 묶어 부른다. */
    Map<UUID, String> labels(Collection<UUID> administrators);

    /** 로그인 ID 또는 이름이 정확히 일치하는 관리자. 이름은 보호 색인으로만 비교한다. */
    Set<UUID> matching(String text);
}
