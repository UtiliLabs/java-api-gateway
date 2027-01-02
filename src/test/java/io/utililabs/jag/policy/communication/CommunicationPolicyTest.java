package io.utililabs.jag.policy.communication;

import io.utililabs.jag.configuration.SettingsTemplate;
import io.utililabs.jag.policy.communication.management.CommunicationWorkbookTemplate;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 설정 파일의 유형별 왕복과 전송·보존 경계에 대한 통합 검증 입력이다. */
class CommunicationPolicyTest {
    private static final CommunicationWorkbookTemplate TEMPLATE=new CommunicationWorkbookTemplate(null);

    private static SettingsTemplate.Row row(SettingsTemplate.Tab tab,List<String> values) {
        var cells=new HashMap<String,String>();
        for (int i=0;i<values.size();i++) cells.put(tab.columns().get(i).key(),values.get(i));
        return new SettingsTemplate.Row(tab.name(),2,cells);
    }

    @Test void roundTrip() {
        var callback=new AsyncPolicy.Callback("ADH-0010","OUT01","/callback","AUTH-001",5000,1,100);
        check(new TimeoutPolicy("제한",true,false,100,200,200,300,300,1000));
        check(new HealthPolicy("조회",true,HealthPolicy.Mode.HTTP,5000,300,3,2,"/health",
                HealthPolicy.Method.HEAD,List.<Integer>of(200,204)));
        check(new CircuitPolicy("차단",true,50,10,60,70,3000,5000,2));
        check(new RetryPolicy("재시도",true,0,null,2000));
        check(new AsyncPolicy("접수",false,100,10,1024,60000,2_592_000_000L,0,null,"X_REQUEST_ID",null,true,callback));
    }

    private static void check(@org.jspecify.annotations.NonNull CommunicationPolicy policy) {
        var document=TEMPLATE.flatten("POL-ORD-001",policy);
        var data=row(TEMPLATE.tabs().getFirst(),document.get("DATA").getFirst());
        var details=document.get("TYPE_DETAIL").stream().map(values->row(TEMPLATE.tabs().getLast(),values)).toList();
        assertEquals(policy,TEMPLATE.assemble(data,Map.of("TYPE_DETAIL",details)));
        assertEquals(policy.typeKey().type(),TEMPLATE.typeFor(data));
    }

    @Test void refuseInvalidTimingAndTargets() {
        assertThrows(IllegalArgumentException.class,()->new TimeoutPolicy("기본",false,true,100,100,100,100,100,500));
        assertThrows(IllegalArgumentException.class,()->new RetryPolicy("비활성",true,0,100,500));
        assertThrows(IllegalArgumentException.class,()->new RetryPolicy("기한 초과",true,1,500,500));
        assertThrows(IllegalArgumentException.class,()->new HealthPolicy("외부 주소",true,
                HealthPolicy.Mode.HTTP,5000,300,3,2,"//invalid.example",HealthPolicy.Method.GET,List.<Integer>of(200)));
        assertThrows(IllegalArgumentException.class,()->new AsyncPolicy("전달 누락",true,10,1,512,
                60000,60000,0,null,"X_REQUEST_ID",null,false,null));
    }
}
