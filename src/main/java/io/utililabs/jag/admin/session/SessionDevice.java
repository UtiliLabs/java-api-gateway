package io.utililabs.jag.admin.session;

/**
 * 세션 목록에서 본인이 다른 접속을 구별하도록 돕는 분류명이다.
 * 요청 헤더는 위조할 수 있다. 원문을 보관하지 않고 권한·세션 검증에 사용하지 않는다.
 */
public final class SessionDevice {
    private final String label;

    private SessionDevice(String label) {
        this.label = label;
    }

    /** 브라우저와 운영체제의 알려진 표식만 읽는다. 값이 없거나 너무 길면 미확인으로 분류한다. */
    public static SessionDevice from(String agent) {
        if (agent == null || agent.length() > 1024) {
            return new SessionDevice("미확인");
        }
        String browser = browser(agent);
        String system = system(agent);
        return new SessionDevice(browser == null ? system == null ? "미확인" : system
                : system == null ? browser : browser + " · " + system);
    }

    private static String browser(String agent) {
        // 호환성을 위해 Edge도 Chrome과 Safari 표식을 보내므로 제품 고유 표식을 먼저 읽는다.
        if (agent.contains("Edg/") || agent.contains("EdgA/") || agent.contains("EdgiOS/")) return "Edge";
        if (agent.contains("Whale/")) return "Whale";
        if (agent.contains("SamsungBrowser/")) return "Samsung Internet";
        if (agent.contains("Firefox/") || agent.contains("FxiOS/")) return "Firefox";
        if (agent.contains("Chrome/") || agent.contains("CriOS/")) return "Chrome";
        if (agent.contains("Safari/") && agent.contains("Version/")) return "Safari";
        return null;
    }

    private static String system(String agent) {
        if (agent.contains("Android")) return "Android";
        if (agent.contains("iPad")) return "iPadOS";
        if (agent.contains("iPhone")) return "iOS";
        if (agent.contains("Windows NT")) return "Windows";
        if (agent.contains("Macintosh")) return "macOS";
        if (agent.contains("Linux")) return "Linux";
        return null;
    }

    /** DB에 보관할 고정 분류명이다. */
    public String label() {
        return label;
    }
}
