package io.utililabs.jag.bootstrap.setup;

/** 운영자가 고쳐야 진행할 수 있는 거절이다. 메시지는 그대로 표시되므로 비밀과 접속 문자열을 넣지 않는다. */
public final class SetupRefused extends RuntimeException {
    @java.io.Serial private static final long serialVersionUID = 1L;
    private final String state;

    SetupRefused(String state, String message) {
        super(message);
        this.state = state;
    }

    /** 자동화 도구가 구별하는 고정 코드다. */
    public String state() {
        return state;
    }
}
