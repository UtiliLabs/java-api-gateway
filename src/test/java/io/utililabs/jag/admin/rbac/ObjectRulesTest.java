package io.utililabs.jag.admin.rbac;

import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 전체와 개별 배정의 교집합, 범위를 벗어난 허용·거부, 알 수 없는 유형을 구분한다. */
class ObjectRulesTest {
    @Test
    void assignmentAndRuleMustCoverSameObject() {
        var first = UUID.randomUUID();
        var second = UUID.randomUUID();
        var rules = new ObjectRules();
        rules.add(true, "OBJECT", first, "OBJECT", second.toString());
        assertFalse(rules.resolve().present());
        rules.add(true, "OBJECT", first, "ALL", null);
        assertTrue(rules.resolve().allows(first));
        assertFalse(rules.resolve().allows(second));
        rules.add(false, "ALL", null, "OBJECT", first.toString());
        rules.add(true, "ALL", null, "ALL", null);
        assertFalse(rules.resolve().allows(first));
        assertTrue(rules.resolve().allows(second));
        assertFalse(rules.resolve().allows(null));
        rules.add(false, "ALL", null, "UNKNOWN", "other");
        assertFalse(rules.resolve().present());
    }
}
