package io.utililabs.jag.policy.assignment;

import io.utililabs.jag.policy.*;
import io.utililabs.jag.policy.AssignmentDocument.*;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 최종 통합에서 정책 순서, 보호 헤더, 원본 유지와 전달 실패를 함께 확인한다. */
class AssignmentPlanTest {
    private static AssignmentDocument document(Base base,Rule... rules) {
        return new AssignmentDocument("요청 전달",true,ValueItemDocument.Direction.REQUEST,null,base,List.of(rules));
    }

    private static Rule set(Target target,String key,Conflict conflict) {
        return new Rule(target,key,Action.SET,null,Source.GID,null,null,conflict,null);
    }

    private static AssignmentSample.Result run(AssignmentDocument doc,String body) {
        var sample=new ValueSample("X-Id: first\nX-Id: second\nContent-Type: application/json",body,"UTF_8");
        return new AssignmentSample(sample,"local","global","internal").evaluate(doc,Map.of(),"digest");
    }

    @Test void allowThenRenameKeepsRepeatedValuesAndSeparatesGid() {
        var doc=document(Base.ALLOWLIST,
                new Rule(Target.HEADER,"x-id",Action.ALLOW,null,Source.NONE,null,null,Conflict.KEEP,null),
                new Rule(Target.HEADER,"X-ID",Action.RENAME,"X-Old",Source.NONE,null,null,Conflict.FAIL,null),
                set(Target.HEADER,"X-ID",Conflict.FAIL));
        var result=run(doc,null);
        assertEquals(List.of("first","second"),result.headers().get("x-old"));
        assertEquals(List.of("global"),result.headers().get("x-id"));
    }

    @Test void rejectsProtectedNamesAndHeaderInjection() {
        assertThrows(IllegalArgumentException.class,()->set(Target.HEADER,"Authorization",Conflict.CHANGE));
        assertThrows(IllegalArgumentException.class,()->set(Target.HEADER,"X-Id\r\nX-Other",Conflict.CHANGE));
        assertThrows(IllegalArgumentException.class,()->set(Target.JSON_BODY,"/data/password",Conflict.CHANGE));
    }

    @Test void preservesOriginalIfKeptAndRejectsDuplicateOrMissingParents() {
        var doc=document(Base.SAFE,set(Target.JSON_BODY,"/data/id",Conflict.KEEP));
        assertFalse(run(doc,"{ \"data\": {\"id\":\"keep\"} }").changed());
        assertEquals("{\"data\":{\"id\":\"global\"}}",run(doc,"{\"data\":{}}").body());
        assertThrows(IllegalArgumentException.class,()->run(doc,"{}"));
        assertThrows(IllegalArgumentException.class,()->run(doc,"{\"data\":{},\"data\":{}}"));
    }
}
