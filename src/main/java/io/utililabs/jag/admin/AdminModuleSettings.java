package io.utililabs.jag.admin;

import java.util.Set;
import java.util.regex.Pattern;

/**
 * 관리 콘솔을 조립할 때 기동 계층이 정해 주는 값이다. 실행 중에는 바뀌지 않는다.
 *
 * @param environment 설치 환경 코드(DEV·TEST·PROD)
 * @param modules 켜진 기능 모듈 이름
 * @param disabledMenus 꺼진 기능 모듈이 소유한 메뉴. 권한이 있어도 쓸 수 없다
 * @param brand 로그인 전부터 보이는 콘솔 표시
 */
public record AdminModuleSettings(String environment, Set<String> modules, Set<String> disabledMenus, Brand brand) {
    /** 집합을 바꿀 수 없게 고정한다. */
    public AdminModuleSettings {
        modules = Set.copyOf(modules);
        disabledMenus = Set.copyOf(disabledMenus);
    }

    /**
     * 화면 제목 옆의 용도 표시와 대표 색이다. 잘못된 값으로 조용히 기본값을 쓰지 않고 기동을 멈춘다.
     *
     * @param purpose 이 설치의 용도. 20자 이내
     * @param primary 버튼과 강조에 쓰는 색
     * @param navigation 왼쪽 메뉴 배경 색
     */
    public record Brand(String purpose, String primary, String navigation) {
        private static final Pattern PURPOSE = Pattern.compile("[A-Za-z0-9가-힣][A-Za-z0-9가-힣 _.-]{0,19}");
        private static final Pattern COLOR = Pattern.compile("#[0-9a-fA-F]{6}");

        /** 형식이 틀리면 어느 설정 키를 고쳐야 하는지 알린다. */
        public Brand {
            require(PURPOSE, purpose, "jag.instance.purpose");
            require(COLOR, primary, "jag.ui.theme.primary");
            require(COLOR, navigation, "jag.ui.theme.nav");
        }

        private static void require(Pattern pattern, String value, String key) {
            if (value == null || !pattern.matcher(value).matches()) {
                throw new IllegalArgumentException(key + " 설정을 확인하십시오.");
            }
        }
    }
}
