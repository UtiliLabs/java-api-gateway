package io.utililabs.jag.shared;

import static org.junit.jupiter.api.Assertions.*;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** 전체·대상 한정·제외가 섞인 파일 권한을 검증한다. */
class ObjectActionsTest {
    private final UUID first = UUID.randomUUID();
    private final UUID second = UUID.randomUUID();

    @Test
    void exportMatchesOnlyCommonObjects() {
        var actor = new ManagementActor(first, "operator", second, "DEV", Set.of(), "request",
                Map.<String,ObjectAccess>of("catalog:view", new ObjectAccess(true, Set.of(first)),
                       "catalog:export", new ObjectAccess(false, Set.of(first, second)),
                       "catalog:edit", new ObjectAccess(false, Set.of(first))));
        var result = ObjectActions.download(actor, "catalog", false, false);
        assertEquals(new ObjectAccess(false, Set.of(second)), result.view());
        assertFalse(result.create());
        assertThrows(SafeFailure.class, () -> ObjectActions.download(actor, "catalog", true, false));
        assertThrows(SafeFailure.class, () -> ObjectActions.download(actor, "catalog", false, true));
    }

    @Test
    void exclusionsAccumulateAndDisjointGrantsReject() {
        var a = new ObjectAccess(true, Set.of(first));
        var b = new ObjectAccess(true, Set.of(second));
        assertEquals(new ObjectAccess(true, Set.of(first, second)), a.intersect(b));
        assertFalse(new ObjectAccess(false, Set.of(second)).intersect(new ObjectAccess(false, Set.of(first))).present());
    }
}
