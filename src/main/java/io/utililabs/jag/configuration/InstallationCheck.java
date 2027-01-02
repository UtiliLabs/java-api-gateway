package io.utililabs.jag.configuration;

/** 실행 역할별로 제공하는 읽기 전용 설치 검사다. 업무 요청을 받기 전에만 호출한다. */
@FunctionalInterface
public interface InstallationCheck {
    /** 불일치 시 비밀을 포함하지 않는 실패 항목을 돌려주고 DB 연결 예외는 호출자에게 전달한다. */
    InstallationFinding inspect();
}
