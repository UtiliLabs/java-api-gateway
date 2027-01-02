package io.utililabs.jag.oauth.internal.policy;

import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import io.utililabs.jag.shared.SafeFailure;
import java.util.*;
import org.junit.jupiter.api.Test;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.*;
import static org.junit.jupiter.api.Assertions.*;

/** 서버와 Access 정책의 입력 경계, 양식에서 편집할 수 없는 갱신 값의 보존을 대조한다. */
class PolicyWorkbookTemplateTest {
    private final PolicyWorkbookTemplate form=new PolicyWorkbookTemplate(null);
    private final Row token=new Row("DATA",3,Map.of("id","CUSTOM","name","주문 조회","type","ACCESS_POLICY","enabled","사용"));
    private final Row detail=new Row("ACCESS_POLICY",3,Map.of("format","OPAQUE","seconds","900","skew","0"));
    private final Row audience=new Row("AUDIENCE",3,Map.of("audience","JAG_API"));

    @Test
    void protectedRefreshSurvivesFileEdit() {
        var refresh=new Refresh(86400,3600,12);
        var before=new OAuthPolicyDocument("이전",true,null,new Access(Format.OPAQUE,null,300,0,List.of("JAG_API"),refresh));
        var cells=form.flatten("CUSTOM",before);
        assertFalse(cells.toString().contains("86400"));
        assertEquals(TOKEN,form.typeFor(token));
        var updated=form.assemble(token,Map.of("ACCESS_POLICY",List.of(detail),"AUDIENCE",List.of(audience)));
        assertNull(updated.access().refresh());
        assertEquals(refresh,form.mergeProtected(updated,before).access().refresh());
        assertEquals(900,form.mergeProtected(updated,before).access().seconds());
    }

    @Test
    void conflictingRowsAreRejected() {
        assertThrows(SafeFailure.class,()->form.assemble(token,Map.of("AUTH_SERVER",List.of(detail))));
        assertThrows(SafeFailure.class,()->form.assemble(token,Map.of("ACCESS_POLICY",List.of(detail),
                "AUDIENCE",List.of(audience,audience))));
        assertThrows(SafeFailure.class,()->form.assemble(token,Map.of("ACCESS_POLICY",List.of(detail))));
    }

    @Test
    void policyInputsRejectIncompatibleCombinations() {
        assertThrows(IllegalArgumentException.class,()->new Refresh(3600,3601,1));
        assertThrows(IllegalArgumentException.class,()->new FailureLimit(300,101,300));
        assertThrows(IllegalArgumentException.class,()->new Access(Format.JWT,null,600,0,List.of("API"),null));
        assertThrows(IllegalArgumentException.class,()->new Access(Format.OPAQUE,Algorithm.RS256,600,0,List.of("API"),null));
        var limits=new FailureLimit(300,10,300);
        assertThrows(IllegalArgumentException.class,()->new Server("https://example.invalid?issuer=x",
                List.of(Grant.CLIENT_CREDENTIALS),"TKN-1",null,limits));
        assertThrows(IllegalArgumentException.class,()->new Server("https://example.invalid",
                List.of(Grant.REFRESH_TOKEN),"TKN-1",null,limits));
    }
}
