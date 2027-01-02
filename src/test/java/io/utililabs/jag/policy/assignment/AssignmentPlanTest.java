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

    private static Rule fixed(Target target,String selector,String value) {
        return new Rule(target,selector,Action.SET,null,Source.FIXED,null,value,Conflict.CHANGE,null);
    }

    @Test void fixedKeepsLeadingZeroAndUsesJsonString() {
        var doc=document(Base.SAFE,fixed(Target.HEADER,"X-Branch","0012"),
                fixed(Target.JSON_BODY,"/branch","서울"));
        var result=run(doc,"{}");
        assertEquals(List.of("0012"),result.headers().get("x-branch"));
        assertEquals("{\"branch\":\"서울\"}",result.body());
        assertFalse(doc.toString().contains("0012"));
    }

    @Test void rejectsCredentialLocationsAndMultipleSources() {
        assertThrows(IllegalArgumentException.class,()->fixed(Target.HEADER,"X-Key","Bearer abc"));
        assertThrows(IllegalArgumentException.class,()->fixed(Target.HEADER,"X-Key","a\r\nb"));
        assertThrows(IllegalArgumentException.class,()->fixed(Target.HEADER,"X-Key","서울"));
        assertThrows(IllegalArgumentException.class,()->fixed(Target.JSON_BODY,"/data/accessToken","abc"));
        assertThrows(IllegalArgumentException.class,()->fixed(Target.JSON_BODY,"/client_secret","abc"));
        assertThrows(IllegalArgumentException.class,()->new Rule(Target.HEADER,"X-Key",Action.SET,null,
                Source.GID,null,"0012",Conflict.CHANGE,null));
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
