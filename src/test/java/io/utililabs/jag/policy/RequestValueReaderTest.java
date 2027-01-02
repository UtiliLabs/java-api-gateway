package io.utililabs.jag.policy;

import io.utililabs.jag.policy.ValueItemDocument.Format;
import io.utililabs.jag.policy.ValueItemDocument.Selector;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 최종 통합 시 시안·엑셀·실행 경로의 추출 규칙을 같은 예제로 확인한다. */
class RequestValueReaderTest {
    @Test
    void equivalentPathsCannotBeSubmittedTwice() {
        var dot=new Selector(Format.JSON,"$.order.id",null,0,0);
        var pointer=new Selector(Format.JSON,"/order/id",null,0,0);
        var input=new RequestValueReader(Map.of(),"""
                {"order":{"id":"000123"}}
                """.getBytes(StandardCharsets.UTF_8));
        assertEquals("000123",RequestValueReader.compile(dot).read(input));
        assertEquals("000123",RequestValueReader.compile(pointer).read(input));
        assertThrows(IllegalArgumentException.class,()->new ValueItemDocument("주문",true,"REQUEST",Set.of("TRACE_ID"),
                false,100,List.<Selector>of(dot,pointer),ValueItemDocument.ValueType.STRING,null));
    }

    @Test
    void invalidSelectorsNeverReachThePlan() {
        for (var path:List.of("$.order.*","$.order..id","/order/~9","$.order.password","/order/access_token")) {
            var selector=new Selector(Format.JSON,path,null,0,0);
            assertThrows(IllegalArgumentException.class,()->RequestValueReader.check(selector));
        }
    }

    @Test
    void brokenCharacterBoundaryDoesNotCreateAReplacementId() {
        var input=new RequestValueReader(Map.of(),"가01".getBytes(StandardCharsets.UTF_8));
        assertEquals("01",RequestValueReader.compile(new Selector(Format.FIXED,null,"UTF_8",1,2,
                ValueItemDocument.Unit.CHAR)).read(input));
        assertNull(RequestValueReader.compile(new Selector(Format.FIXED,null,"UTF_8",0,2)).read(input));
        assertEquals("01",RequestValueReader.compile(new Selector(Format.FIXED,null,"UTF_8",3,2)).read(input));
    }
}
