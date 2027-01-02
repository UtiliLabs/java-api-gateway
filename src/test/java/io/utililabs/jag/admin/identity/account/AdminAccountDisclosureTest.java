package io.utililabs.jag.admin.identity.account;

import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 타인 원문은 요청한 항목만 읽도록 복호화 전에 입력을 제한한다. */
class AdminAccountDisclosureTest {
    @Test
    void onlyExplicitFields() {
        var input = InputDocument.of(Map.of("fields", List.of("employeeNo", "phone")));
        assertEquals(List.of("employeeNo", "phone"), AdminAccountActionService.revealFields(input));
        input.finish();
    }

    @Test
    void rejectMissingDuplicateUnknownAndOversizedSelections() {
        for (var fields : List.of(List.of(), List.of("phone", "phone"), List.of("email", "password"),
                List.of("phone", "employeeNo", "email", "name"))) {
            var input = InputDocument.of(Map.of("fields", fields));
            AdminAccountActionService.revealFields(input);
            assertThrows(SafeFailure.class, input::finish);
        }
        var missing = InputDocument.of(Map.of());
        AdminAccountActionService.revealFields(missing);
        assertThrows(SafeFailure.class, missing::finish);
    }
}
