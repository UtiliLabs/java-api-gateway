package io.utililabs.jag.policy.response;

import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.policy.response.ResponseDocument.*;
import io.utililabs.jag.policy.response.management.ResponseWorkbookTemplate;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 최종 통합에서 두 유형의 승인 직렬화와 상태 의미·메시지 보호를 확인한다. */
class ResponseSettingTest {
    private static Mapping mapping(String original,int status,String message) {
        return new Mapping(Stage.TARGET,original,status,"ORDER.STATUS","주문 처리",message,null);
    }

    @Test void statusAndBodyAreIndependent() {
        assertEquals(200,mapping("201",200,null).status());
        assertEquals(502,mapping("500",502,"MSG-ORD-001").status());
        assertThrows(IllegalArgumentException.class,()->mapping("403",200,null));
        assertThrows(IllegalArgumentException.class,()->mapping("401",404,null));
        assertThrows(IllegalArgumentException.class,()->mapping("204",200,null));
        assertThrows(IllegalArgumentException.class,()->mapping("201",200,"MSG-ORD-001"));
        var rule=mapping("201",200,null);
        assertThrows(IllegalArgumentException.class,()->new ResponseDocument("중복",true,Scope.SYSTEM,
                null,null,null,List.of(rule,rule)));
    }

    @Test void keepsTypeAndEscapesTheRenderedValue() {
        var message=new ErrorMessageDocument("주문 오류",true,"ORDER.STATUS","KO_KR",502,"거래 {tid}",List.of("tid"));
        var policy=new ResponseDocument("주문 응답",true,Scope.API,"TRX-ORD-0001",null,null,
                List.of(mapping("500",502,"MSG-ORD-001")));
        var codec=new DocumentCodec(List.of(ResponseSetting.CODE,ResponseSetting.MESSAGE));
        assertEquals(message,codec.read(ResponseSetting.MESSAGE,1,codec.write(message)));
        assertEquals(policy,codec.read(ResponseSetting.CODE,1,codec.write(policy)));
        var text=new String(message.compile().render("A\"B"),StandardCharsets.UTF_8);
        assertEquals("거래 A\"B",tools.jackson.databind.json.JsonMapper.shared().readTree(text).get("message").stringValue());
        assertThrows(IllegalArgumentException.class,()->new ErrorMessageDocument("비밀",true,"ORDER.STATUS",
                "KO_KR",502,"{password}",List.of("password")));
        assertEquals(3,new ResponseWorkbookTemplate(null).tabs().size());
    }
}
