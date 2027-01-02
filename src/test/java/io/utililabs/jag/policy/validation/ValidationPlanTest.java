package io.utililabs.jag.policy.validation;

import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValidationDocument.*;
import io.utililabs.jag.policy.ValueItemDocument;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 최종 통합에서 명령별 단락 평가와 설계상 지원하는 고급 식의 경계를 확인한다. */
class ValidationPlanTest {
    private static Rule rule(List<String> commands,Condition condition,String code) {
        return new Rule("ORDER-ID",commands,null,condition,code,"주문 번호 확인");
    }

    private static ValidationPlan plan(Rule... rules) {
        return ValidationPlan.compile(new ValidationDocument("주문",true,ValueItemDocument.Direction.REQUEST,
                null,"CMD",1000,List.of(rules)));
    }

    private record Input(Map<String,String> values) implements ValidationValues {
        @Override public String text(String item) { return values.get(item); }
        @Override public int byteLength(String item) { return values.getOrDefault(item,"").getBytes(StandardCharsets.UTF_8).length; }
    }

    @Test void mergesCommonAndCommandStepsAndStopsAtFirstFailure() {
        var compiled=plan(rule(List.of("NEW"),new Required(),"MISSING"),
                rule(List.of(),new Allowed(List.of("AB","CD")),"INVALID"),
                rule(List.of("NEW"),new Regex("^AB$"),"FORMAT"));
        assertEquals("MISSING",compiled.firstFailure(new Input(Map.of("CMD","NEW"))).code());
        var result=compiled.inspect(new Input(Map.of("CMD","NEW","ORDER-ID","XX")));
        assertEquals(List.of("통과","실패","미실행"),result.states());
        assertEquals("INVALID",result.failure().code());
        assertNull(compiled.firstFailure(new Input(Map.of("ORDER-ID","CD"))));
        assertEquals("FORMAT",compiled.firstFailure(new Input(Map.of("CMD","NEW","ORDER-ID","CD"))).code());
    }

    @Test void keepsBytesSeparateFromCharactersAndSkipsAbsentOptionalInput() {
        var condition=new Advanced("jag.byteLen(v[\"ORDER-ID\"]) == 3 && size(v[\"ORDER-ID\"]) == 1",List.of("ORDER-ID"));
        var compiled=plan(rule(List.of(),condition,"SIZE"));
        assertNull(compiled.firstFailure(new Input(Map.of())));
        assertNull(compiled.firstFailure(new Input(Map.of("ORDER-ID","가"))));
        assertEquals("SIZE",compiled.firstFailure(new Input(Map.of("ORDER-ID","ABC"))).code());
    }

    @Test void rejectsUnregisteredFieldsDynamicPatternsAndNonBooleanExpressions() {
        for (var source:List.of("v.UNKNOWN == ''","v.CODE.matches(v.CODE)","v.CODE","[1,2].exists(x,x==1)"))
            assertThrows(IllegalArgumentException.class,()->ValidationExpression.compile(source,Set.of("CODE"),1000));
        assertThrows(IllegalArgumentException.class,()->ValidationExpression.compile("v.CODE == 'OK'",Set.of("CODE"),1));
    }
}
