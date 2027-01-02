package io.utililabs.jag.admin.menu;

import java.util.regex.Pattern;

/** 표시 설정만 받는다. 화면의 열을 추가하거나 DB 정렬 표현식을 받는 통로가 아니다. */
final class ColumnLayout {
    private static final Pattern FIELD=Pattern.compile("[+-][a-z][a-z0-9-]{0,63}:[^|\\p{Cntrl}]{1,80}");
    private ColumnLayout() {}

    static String key(String value) {
        return value.substring(1,value.indexOf('|'));
    }

    static boolean valid(String value) {
        var parts=value.split("[|]",-1);
        if (parts.length!=4 || !FIELD.matcher(parts[0]).matches() || !parts[1].matches("[LCR]?")
                || !parts[3].matches("[AD]?") || !parts[2].matches("[0-9]{0,3}")) return false;
        if (parts[2].isEmpty()) return true;
        int width=Integer.parseInt(parts[2]);
        return width>=64 && width<=800;
    }
}
