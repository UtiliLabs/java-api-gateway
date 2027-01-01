package io.utililabs.jag.admin.identity;

/**
 * 계정 개인정보의 화면 표시 형식을 한곳에서 정한다. 가린 값은 표시에만 쓰고 저장 입력으로 다시 받지 않는다.
 * 본인 화면은 더 많이 가리고, 계정 관리 화면은 같은 계정인지 구별할 수 있을 만큼만 남긴다.
 */
public final class PersonalMask {
    private PersonalMask() {}

    /** 첫 글자만 남긴 이름. 세션 표시와 내 계정에 쓴다. */
    static String name(String value) {
        if (value == null) {
            return null;
        }
        int first = value.offsetByCodePoints(0, 1);
        return value.substring(0, first) + "*".repeat(Math.min(8, Math.max(1, value.codePointCount(first, value.length()))));
    }

    /** 앞 두 글자와 도메인을 남긴 이메일. 계정 관리에 쓴다. */
    public static String email(String value) {
        return email(value, 2, "****");
    }

    /** 첫 글자와 도메인만 남긴 이메일. 내 계정에 쓴다. */
    static String ownEmail(String value) {
        return email(value, 1, "***");
    }

    private static String email(String value, int keep, String hidden) {
        if (value == null) {
            return null;
        }
        int at = value.lastIndexOf('@');
        return at < 1 ? hidden : value.substring(0, Math.min(keep, at)) + hidden + value.substring(at);
    }

    /** 가운데 자리를 가린 전화번호. 구분 기호가 없으면 마지막 네 자리만 남긴다. */
    public static String phone(String value) {
        if (value == null) {
            return null;
        }
        String[] parts = value.split("-");
        return parts.length == 3 ? parts[0] + "-****-" + parts[2] : ownPhone(value);
    }

    /** 마지막 네 자리만 남긴 전화번호. */
    static String ownPhone(String value) {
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
