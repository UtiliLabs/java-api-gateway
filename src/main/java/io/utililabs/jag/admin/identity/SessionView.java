package io.utililabs.jag.admin.identity;

import java.util.List;

/**
 * 로그인을 마친 화면이 처음 받는 표시 정보다. 권한과 기능 모듈은 메뉴·버튼 표시에만 쓰고 인가 근거가 되지 않는다.
 *
 * @param login 로그인 ID
 * @param displayName 일부를 가린 이름. 이름을 등록하지 않았으면 null이다
 * @param group 대표 권한 그룹 ID
 * @param role 대표 권한 그룹 이름
 * @param environment 설치 환경 코드
 */
public record SessionView(String login, String displayName, String group, String role, String environment,
                          List<String> permissions, List<String> modules) {}
