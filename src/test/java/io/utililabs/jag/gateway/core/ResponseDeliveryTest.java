package io.utililabs.jag.gateway.core;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** 오류 재시도 간격을 헤더 이름 표기 방식에 관계없이 보존한다. */
class ResponseDeliveryTest {
    @Test void preserveRetryAfter() {
        var source=Map.of("retry-after",List.of("60"));
        var target=new TreeMap<String,List<String>>(String.CASE_INSENSITIVE_ORDER);
        assertThrows(IllegalArgumentException.class,()->ResponseDelivery.requirePreserved(source,target));
        target.put("Retry-After",List.of("5"));
        assertThrows(IllegalArgumentException.class,()->ResponseDelivery.requirePreserved(source,target));
        target.put("Retry-After",List.of("60"));
        ResponseDelivery.requirePreserved(source,target);
    }
}
