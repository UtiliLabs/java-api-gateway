package io.utililabs.jag.admin.menu;

import java.util.regex.Pattern;

/**
 * 목록 컬럼 표시 설정 한 줄({@code [+-]경로:열|내용 맞춤|너비|행 정렬[|머리글 맞춤]})의 형식을 검사한다.
 * 표시 설정만 받는다. 화면의 열을 추가하거나 DB 정렬 표현식을 받는 통로가 아니다.
 * 머리글 맞춤은 선택 칸이라 네 칸으로 저장된 기존 설정도 그대로 유효하다.
 */
final class ColumnLayout {
    private static final Pattern FIELD=Pattern.compile("[+-][a-z][a-z0-9-]{0,63}:[^|\\p{Cntrl}]{1,80}");
    private ColumnLayout() {}

    /** 중복 검사용으로 부호를 뺀 {@code 경로:열}을 돌려준다. {@link #valid}를 통과한 값만 넘긴다. */
    static String key(String value) {
        return value.substring(1,value.indexOf('|'));
    }

    /**
     * 설정 한 줄이 허용 형식인지 판정한다. 열이 실제 목록에 있는지는 화면이 다시 걸러 낸다.
     *
     * @param value 설정 한 줄, null 불가
     * @return 칸 수·맞춤(L/C/R)·행 정렬(A/D)·너비(64~800px)가 모두 맞으면 true
     */
    static boolean valid(String value) {
        var parts=value.split("[|]",-1);
        // 다섯 번째 칸(머리글 맞춤)은 선택이다. 비어 있으면 내용 맞춤을 따른다.
        if (parts.length<4 || parts.length>5 || !FIELD.matcher(parts[0]).matches() || !parts[1].matches("[LCR]?")
                || !parts[3].matches("[AD]?") || !parts[2].matches("[0-9]{0,3}")
                || parts.length==5 && !parts[4].matches("[LCR]?")) return false;
        if (parts[2].isEmpty()) return true;
        int width=Integer.parseInt(parts[2]);
        return width>=64 && width<=800;
    }
}
