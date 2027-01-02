package io.utililabs.jag.admin.identity;

/**
 * 계정 개인정보의 화면 표시 형식을 한곳에서 정한다. 가린 값은 표시에만 쓰고 저장 입력으로 다시 받지 않는다.
 * 타인 계정을 조회할 때만 적용한다. 본인 여부는 서버 인증 주체로 판단한다.
 */
public final class PersonalMask {
    private PersonalMask() {}

    /** 타인 이름은 첫 글자만 표시한다. 한 글자 이름과 보조 평면 문자도 원문 전체가 노출되지 않는다. */
    public static String name(String value) {
        if (value == null || value.isBlank()) return null;
        int end = value.offsetByCodePoints(0, 1);
        return end == value.length() ? "***" : value.substring(0,end) + "***";
    }

    /** 앞 두 글자와 도메인을 남긴 이메일. 계정 관리에 쓴다. */
    public static String email(String value) {
        String hidden = "****";
        if (value == null) {
            return null;
        }
        int at = value.lastIndexOf('@');
        return at < 1 ? hidden : value.substring(0, Math.min(2, at)) + hidden + value.substring(at);
    }

    /** 가운데 자리를 가린 전화번호. 구분 기호가 없으면 마지막 네 자리만 남긴다. */
    public static String phone(String value) {
        if (value == null) {
            return null;
        }
        String[] parts = value.split("-");
        return parts.length == 3 ? parts[0] + "-****-" + parts[2] : phoneSuffix(value);
    }

    /** 마지막 네 자리만 남긴 전화번호. */
    private static String phoneSuffix(String value) {
        if (value == null) {
            return null;
        }
        return "***-****-" + (value.length() <= 4 ? "****" : value.substring(value.length() - 4));
    }

    /** 앞 구분만 남긴 사번. 구분 기호가 없으면 첫 글자만 남긴다. */
    public static String employeeNo(String value) {
        if (value == null) {
            return null;
        }
        int dash = value.indexOf('-');
        return (dash > 0 ? value.substring(0, dash + 1) : value.substring(0, 1)) + "***";
    }
}
