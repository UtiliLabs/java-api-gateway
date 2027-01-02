package io.utililabs.jag.admin.menu;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 메뉴 기본값과 개인 설정 모두 예전 문자열을 보존하며 머리글만 선택해서 바꿀 수 있다. */
class ColumnLayoutTest {
    @Test
    void optionalHeadingDoesNotChangeIdentity() {
        var legacy="+trade-log:거래 ID|L|260|D";
        assertTrue(ColumnLayout.valid(legacy));
        assertTrue(ColumnLayout.valid(legacy+"|C"));
        assertTrue(ColumnLayout.valid("-trade-log:GID||||R"));
        assertEquals(ColumnLayout.key(legacy),ColumnLayout.key(legacy+"|C"));
        assertFalse(ColumnLayout.valid(legacy+"|A"));
        assertFalse(ColumnLayout.valid(legacy+"|C|R"));
    }
}
