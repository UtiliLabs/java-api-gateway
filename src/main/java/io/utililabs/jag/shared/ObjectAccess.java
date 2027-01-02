package io.utililabs.jag.shared;

import java.util.Set;
import java.util.UUID;

/** 한 행위의 대상 범위다. 전체 허용이면 제외 목록, 아니면 허용 목록으로 판정한다. */
public record ObjectAccess(boolean all, Set<UUID> exceptions) {
    /** 권한 원천을 읽은 뒤 요청 도중 범위가 바뀌지 않게 한다. */
    public ObjectAccess {
        exceptions = Set.copyOf(exceptions);
    }

    /** 새 객체처럼 ID가 없는 대상은 제한 없는 전체 권한이 필요하다. */
    public boolean allows(UUID object) {
        return object == null ? all && exceptions.isEmpty() : all != exceptions.contains(object);
    }

    /** 두 권한의 예외가 허용 목록인지 제외 목록인지 각각 반영한다. */
    public ObjectAccess intersect(ObjectAccess other) {
        var ids = new java.util.HashSet<>(exceptions);
        ids.addAll(other.exceptions);
        boolean defaultAccess = all && other.all;
        ids.removeIf(id -> (allows(id) && other.allows(id)) == defaultAccess);
        return new ObjectAccess(defaultAccess, ids);
    }

    /** 하나라도 조회 가능한 범위가 있는지 판정한다. */
    public boolean present() {
        return all || !exceptions.isEmpty();
    }

    /** 공통 설정 목록의 집계와 페이지 조회가 같은 범위 조건을 쓰게 한다. */
    public ListQuery filterConfiguration(ListQuery query) {
        if (exceptions.isEmpty()) return all ? query : query.and("false");
        return query.and(all ? "NOT (o.object_id = ANY(:objectScope))" : "o.object_id = ANY(:objectScope)",
                "objectScope", exceptions.toArray(UUID[]::new));
    }
}
