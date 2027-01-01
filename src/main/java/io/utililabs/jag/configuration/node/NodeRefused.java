package io.utililabs.jag.configuration.node;

/**
 * 이 인스턴스로 기동하거나 계속 실행할 수 없다. 기다려도 풀리지 않으므로 다시 시도하지 않는다.
 * 메시지는 운영자가 기동 로그에서 보고 조치할 수 있는 내용만 담는다.
 */
public final class NodeRefused extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private final String code;

    NodeRefused(String code, String message) {
        super(code + " " + message, null, false, false);
        this.code = code;
    }

    /** 문서와 감시 규칙에서 쓰는 고정 사유 코드다. */
    public String code() {
        return code;
    }
}
