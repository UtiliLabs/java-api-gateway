package io.utililabs.jag.configuration;

import java.util.Objects;

/**
 * 설치 점검 항목 하나의 결과다. 설명에는 비밀번호·접속 문자열·파일 내용을 넣지 않는다.
 *
 * @param item 자동화 도구가 구별하는 고정 코드
 * @param level 결과. FAIL이 하나라도 있으면 설치를 진행하지 않는다
 * @param message 운영자에게 보일 결과와 조치
 */
public record InstallationFinding(String item, Level level, String message) {
    /** 세 값 모두 필요하다. */
    public InstallationFinding {
        Objects.requireNonNull(item);
        Objects.requireNonNull(level);
        Objects.requireNonNull(message);
    }

    /** 확인한 값을 알린다. */
    public static InstallationFinding passed(String item, String message) {
        return new InstallationFinding(item, Level.PASS, message);
    }

    /** 진행할 수 있지만 운영자가 확인해야 한다. */
    public static InstallationFinding warned(String item, String message) {
        return new InstallationFinding(item, Level.WARN, message);
    }

    /** 고쳐야 진행할 수 있다. */
    public static InstallationFinding failed(String item, String message) {
        return new InstallationFinding(item, Level.FAIL, message);
    }

    /** 조건에 따라 정상 설명과 실패 설명 중 하나를 고른다. */
    public static InstallationFinding of(String item, boolean satisfied, String fine, String problem) {
        return satisfied ? passed(item, fine) : failed(item, problem);
    }

    /** 점검 결과의 단계다. */
    public enum Level {
        PASS, WARN, FAIL
    }
}
