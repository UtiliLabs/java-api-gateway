package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.shared.ObjectAccess;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/** 요청 하나에서 단일 권한 키의 유효 범위를 계산한다. 같은 대상의 거부는 그룹 순서에 관계없이 우선한다. */
final class ObjectRules {
    private final Set<UUID> allowed = new HashSet<>();
    private final Set<UUID> denied = new HashSet<>();
    private boolean allowAll;
    private boolean denyAll;

    void add(boolean allow, String assignment, UUID assigned, String kind, String ref) {
        boolean fullAssignment = "ALL".equals(assignment) && assigned == null;
        boolean fullRule = "ALL".equals(kind) && ref == null;
        if (fullAssignment && fullRule) {
            if (allow) allowAll = true;
            else denyAll = true;
            return;
        }
        if ((!fullAssignment && (!"OBJECT".equals(assignment) || assigned == null))
                || (!fullRule && (!"OBJECT".equals(kind) || ref == null))) {
            if (!allow) denyAll = true;
            return;
        }
        try {
            UUID target = fullRule ? assigned : UUID.fromString(ref);
            if (target == null || !fullRule && !target.toString().equalsIgnoreCase(ref)) {
                if (!allow) denyAll = true;
                return;
            }
            if (fullAssignment || target.equals(assigned)) (allow ? allowed : denied).add(target);
        } catch (IllegalArgumentException invalid) {
            if (!allow) denyAll = true;
        }
    }

    ObjectAccess resolve() {
        if (denyAll) return new ObjectAccess(false, Set.of());
        if (allowAll) return new ObjectAccess(true, denied);
        var result = new HashSet<>(allowed);
        result.removeAll(denied);
        return new ObjectAccess(false, result);
    }
}
