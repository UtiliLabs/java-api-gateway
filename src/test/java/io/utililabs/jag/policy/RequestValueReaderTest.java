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
    void xmlPathsRequireOneCompleteScalarInTheRegisteredNamespace() {
        var plan=new XmlValuePlan();
        var id=RequestValueReader.compile(new Selector(Format.XML,"/주문/번호",null,0,0,null,"urn:order"),plan);
        var code=RequestValueReader.compile(new Selector(Format.XML,"/주문/코드",null,0,0,null,"urn:order"),plan);
        String start="<주문 xmlns='urn:order'><번호>01</번호>";
        var sample=start+"<x:코드 xmlns:x='urn:order'><![CDATA[가]]></x:코드></주문>";
        var input=new RequestValueReader(Map.of(),sample.getBytes(StandardCharsets.UTF_8));
        assertEquals("01",id.read(input));
        assertEquals("가",code.read(input));
        for (var invalid:List.of(sample+"<",sample.replace("urn:order","urn:other"),
                start+"<번호>02</번호></주문>",sample.replace("01","<하위/>"),
                "<!DOCTYPE 주문>"+sample)) {
            assertNull(id.read(new RequestValueReader(Map.of(),invalid.getBytes(StandardCharsets.UTF_8))));
        }
    }

    @Test
    void delimitedFieldsUseOneRecordAndCountEmptyFields() {
        var spec=new ValueItemDocument.Delimited("|",3,null,"'");
        var read=RequestValueReader.compile(new Selector(Format.DELIMITED,null,"UTF_8",0,0,null,null,spec));
        var row="A||'B|가'";
        assertEquals("B|가",read.read(new RequestValueReader(Map.of(),row.getBytes(StandardCharsets.UTF_8))));
        for (var invalid:List.of("A|B","A||'B",row+"\nC||D"))
            assertNull(read.read(new RequestValueReader(Map.of(),invalid.getBytes(StandardCharsets.UTF_8))));
    }

    @Test
    void textPatternsRejectAmbiguityAndPreserveLeadingZeros() {
        var read=RequestValueReader.compile(new Selector(Format.TEXT,"id=([0-9]+)","UTF_8",0,0));
        assertEquals("001",read.read(new RequestValueReader(Map.of(),"id=001".getBytes(StandardCharsets.UTF_8))));
        assertNull(read.read(new RequestValueReader(Map.of(),"id=001 id=002".getBytes(StandardCharsets.UTF_8))));
        assertThrows(IllegalArgumentException.class,()->TextValueReader.pattern("()"));
        assertThrows(IllegalArgumentException.class,()->TextValueReader.pattern("(a)(b)"));
    }

    @Test
    void verifiedIdentityDoesNotTrustSameNamedHeaders() {
        var headers=Map.of("client_id",List.of("external"),"claim.sub",List.of("other"));
        var client=RequestValueReader.compile(new Selector(Format.IDENTITY,"client_id",null,0,0));
        var subject=RequestValueReader.compile(new Selector(Format.IDENTITY,"claim.sub",null,0,0));
        var verified=new RequestValueReader(headers,null,"CLIENT-01",Map.of("sub","operator"));
        assertEquals("CLIENT-01",client.read(verified));
        assertEquals("operator",subject.read(verified));
        var unknown=new RequestValueReader(headers,null);
        assertNull(client.read(unknown));
        assertNull(subject.read(unknown));
        var secret=new Selector(Format.IDENTITY,"claim.access_token",null,0,0);
        assertThrows(IllegalArgumentException.class,()->RequestValueReader.check(secret));
    }

    @Test
    void trialMasksProtectedFieldsAndUsesTheSameCandidateOrder() {
        var doc=new ValueItemDocument("번호",true,"REQUEST",Set.of("VALIDATE"),true,20,
                List.<Selector>of(new Selector(Format.HEADER,"X-ID",null,0,0),
                        new Selector(Format.TEXT,"id=([0-9]+)","UTF_8",0,0)),ValueItemDocument.ValueType.STRING,null);
        var sample=new ValueSample("X-id: A\nx-ID: B","id=001","UTF_8");
        var result=sample.evaluate(doc,"digest");
        assertEquals("중복값",result.candidates().getFirst().state());
        assertFalse(result.candidates().getLast().selected());
        assertTrue(new ValueSample("","id=001","UTF_8").evaluate(doc,"digest").candidates().getLast().selected());
        assertEquals("****",result.candidates().getLast().value());
        assertEquals("digest",result.digest());
    }

    @Test
    void brokenCharacterBoundaryDoesNotCreateAReplacementId() {
        var input=new RequestValueReader(Map.of(),"가01".getBytes(StandardCharsets.UTF_8));
        assertEquals("01",RequestValueReader.compile(new Selector(Format.FIXED,null,"UTF_8",1,2,
                ValueItemDocument.Unit.CHAR)).read(input));
        assertNull(RequestValueReader.compile(new Selector(Format.FIXED,null,"UTF_8",0,2)).read(input));
        assertEquals("01",RequestValueReader.compile(new Selector(Format.FIXED,null,"UTF_8",3,2)).read(input));
    }

    @Test
    void gidOrderKeepsOnlyFirstValidCandidateAcrossLocations() {
        var order=new GidOrderDocument(List.<GidOrderDocument.Entry>of(
                new GidOrderDocument.Entry("CHANNEL",true),new GidOrderDocument.Entry("GLOBAL",true),
                new GidOrderDocument.Entry("IGNORED",false)));
        var codec=new io.utililabs.jag.configuration.revision.DocumentCodec(List.of(GidOrderDocument.TYPE));
        var encoded=codec.write(order);
        var tree=tools.jackson.databind.json.JsonMapper.shared().readTree(encoded);
        assertEquals(order.name(),tree.get("name").asString());
        assertTrue(tree.get("enabled").asBoolean());
        assertEquals(order,codec.read(GidOrderDocument.TYPE,GidOrderDocument.TYPE.schema(),encoded));

        var header=new ValueItemDocument("기관",true,"REQUEST",Set.of("TRACE_ID"),false,100,
                List.<Selector>of(new Selector(Format.HEADER,"X-Trace",null,0,0)),ValueItemDocument.ValueType.STRING,null);
        var json=new ValueItemDocument("연계",true,"REQUEST",Set.of("TRACE_ID"),false,100,
                List.<Selector>of(new Selector(Format.JSON,"/gid",null,0,0)),ValueItemDocument.ValueType.STRING,null);
        var items=Map.<String,ValueItemDocument>of("CHANNEL",header,"GLOBAL",json,"IGNORED",header);
        var trial=new ValueSample("X-Trace: not valid","{\"gid\":\"00123\"}","UTF_8");
        var rows=trial.evaluateGids(order,items,"sample").candidates();
        assertFalse(rows.getFirst().selected());
        assertEquals("00123",rows.get(1).value());
        assertTrue(rows.get(1).selected());
        assertEquals("미사용",rows.getLast().state());
        assertNull(rows.getLast().value());
        var empty=new ValueSample("","","").evaluateGids(order,items,"sample");
        assertTrue(empty.candidates().stream().noneMatch(row->row.selected()));
    }
}
