package io.utililabs.jag.keymaterial.protection;

/**
 * 외부 키 파일에 들어가는 대칭 키의 용도다. 용도마다 다른 키를 써서 한 키가 드러나도 다른 정보는 열리지 않게 한다.
 * 새 용도를 추가하면 설치 명령이 만드는 키 파일에도 함께 들어간다.
 */
public enum ProtectionPurpose {
    /** 설정 이관 작업의 임시 산출물 보호용이다. 환경 간에 이 키를 교환하지 않는다. */
    TRANSFER("jag-transfer", "AES"),
    /** 관리자 추가 인증 비밀 */
    ADMIN_MFA("jag-admin-mfa", "AES"),
    /** 관리자 계정의 개인정보 */
    ADMIN_PRIVACY("jag-admin-pii", "AES"),
    /** 개인정보를 정확히 일치하는 값으로 찾는 색인 */
    ADMIN_INDEX("jag-admin-index", "HmacSHA256"),
    /** 알림 채널의 전달 주소 및 인증정보 전용이다. */
    ALERT("jag-alert", "AES");

    private final String alias;
    private final String algorithm;

    ProtectionPurpose(String alias, String algorithm) {
        this.alias = alias;
        this.algorithm = algorithm;
    }

    /** 버전이 붙은 키 별칭이다. 번호는 1부터 시작한다. */
    public String alias(int version) {
        return prefix() + version;
    }

    String prefix() {
        return alias + "-";
    }

    String algorithm() {
        return algorithm;
    }
}
