package io.utililabs.jag.apicatalog;

import io.utililabs.jag.apicatalog.HttpRouteIndex.Outcome;
import io.utililabs.jag.apicatalog.HttpRouteIndex.Route;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 실제 구성 컴파일에 사용하는 경로 색인의 우선순위·충돌·잘못된 URI 경계다. */
class HttpRouteIndexTest {
    @Test
    void fixedPathsAndListenerBoundaries() {
        var index = new HttpRouteIndex<>(List.of(
                new Route<>("one", "GET", "/orders/{id}", 1),
                new Route<>("one", "GET", "/orders/recent", 2),
                new Route<>("one", "POST", "/orders/{number}", 3),
                new Route<>("two", "GET", "/orders/recent", 4)));
        assertEquals(2, index.lookup("one", "GET", "/orders/recent").plan());
        assertEquals(4, index.lookup("two", "GET", "/orders/recent").plan());
        assertEquals(Outcome.NOT_FOUND, index.lookup("two", "GET", "/orders/old").outcome());
        var wrongMethod = index.lookup("one", "DELETE", "/orders/old");
        assertEquals(Outcome.METHOD_NOT_ALLOWED, wrongMethod.outcome());
        assertEquals(Set.of("GET", "POST"), wrongMethod.allowed());
        assertEquals("한", index.lookup("one", "GET", "/orders/%ED%95%9C").variables().get("id"));
        for (var invalid : List.of("//", "/orders/%2e%2e", "/orders/%2F", "/orders/a;b", "/orders/%00")) {
            assertEquals(Outcome.INVALID_PATH, index.lookup("one", "GET", invalid).outcome());
        }
    }

    @Test
    void indexedSegmentPreservesVariableFallbackAndAllow() {
        var index = new HttpRouteIndex<>(List.of(
                new Route<>("one", "GET", "/v1/{group}/{id}", 1),
                new Route<>("one", "GET", "/v1/orders/{id}", 2),
                new Route<>("one", "POST", "/v1/orders/{id}", 3),
                new Route<>("one", "POST", "/v1/customers/{id}", 4),
                new Route<>("one", "GET", "/v1/{group}/", 5)));
        assertEquals(2, index.lookup("one", "GET", "/v1/orders/42").plan());
        assertEquals(1, index.lookup("one", "GET", "/v1/customers/42").plan());
        assertEquals(5, index.lookup("one", "GET", "/v1/orders/").plan());
        assertEquals(Set.of("GET", "POST"), index.lookup("one", "DELETE", "/v1/customers/42").allowed());
    }

    @Test
    void ambiguousVariablesNeverDependOnRegistrationOrder() {
        var first = new Route<>("one", "GET", "/orders/{id}/detail", 1);
        var second = new Route<>("one", "GET", "/orders/current/{field}", 2);
        assertThrows(HttpRouteIndex.Conflict.class, () -> new HttpRouteIndex<>(List.<HttpRouteIndex.Route<Integer>>of(first, second)));
        assertThrows(HttpRouteIndex.Conflict.class, () -> new HttpRouteIndex<>(List.<HttpRouteIndex.Route<Integer>>of(second, first)));
        assertThrows(HttpRouteIndex.Conflict.class, () -> new HttpRouteIndex<>(List.<HttpRouteIndex.Route<Integer>>of(first, first)));
    }
}
