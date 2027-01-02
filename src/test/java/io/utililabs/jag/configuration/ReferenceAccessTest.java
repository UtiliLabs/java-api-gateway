package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 반려된 변경에서 빠진 기존 검증 정책도 변경 전 권한 검사에 남아 있어야 한다. */
class ReferenceAccessTest {
    private record Document(String name,boolean enabled,List<ConfigurationLink> links) implements ConfigurationDocument {}

    private record LinkedTrade(String name,boolean enabled,List<ConfigurationLink> links,
                               List<ConfigurationTopology.Link> sources,ConfigurationTopology.Link target)
            implements ConfigurationTopology.Trade {}

    private static @org.jspecify.annotations.NonNull LinkedTrade trade(ConfigurationLink... links) {
        return new LinkedTrade("거래",true,List.of(links),List.of(),null);
    }

    @Test void assignmentUsesOperatingLinksByDirectionAndObject() {
        var rules=new ConfigurationType<>(ConfigurationKind.FORWARD,"value-assignment",Document.class,1,true,true);
        var trades=new ConfigurationType<>(ConfigurationKind.TRADE,"apis",LinkedTrade.class,1,true,true);
        var rule=new ConfigurationItem<>(UUID.randomUUID(),UUID.randomUUID(),1,rules,"FWD-COM-001",
                new Document("기관 코드",true,List.of()),null,"assignment");
        var request=new ConfigurationLink("ASSIGN","REQUEST_FORWARD",ConfigurationKind.FORWARD,rule.code(),null);
        var response=new ConfigurationLink("ASSIGN","RESPONSE_FORWARD",ConfigurationKind.FORWARD,rule.code(),null);
        var live=new ConfigurationItem<>(UUID.randomUUID(),UUID.randomUUID(),1,trades,"TRX-COM-0001",
                trade(request),null,"live");
        var base=new ConfigurationSnapshot(Map.<UUID,ConfigurationItem<?>>of(rule.id(),rule,live.id(),live),Map.of());
        var editor=new ManagementActor(UUID.randomUUID(),"editor",UUID.randomUUID(),"TEST",
                Set.of("apis:view","apis:edit","apis:request"),"link");
        assertDoesNotThrow(()->ReferenceAccess.requireAssignments(editor,base,base,live.id(),trade(request)));
        assertThrows(SafeFailure.class,()->ReferenceAccess.requireAssignments(editor,base,base,live.id(),trade()));
        assertThrows(SafeFailure.class,()->ReferenceAccess.requireAssignments(editor,base,base,live.id(),trade(response)));
        assertThrows(SafeFailure.class,()->ReferenceAccess.requireAssignments(editor,base,base,null,trade(request)));
        var scoped=new ManagementActor(editor.userId(),editor.login(),editor.sessionId(),editor.environment(),
                editor.permissions(),editor.correlation(),Map.<String,ObjectAccess>of(
                "apis:assign",new ObjectAccess(false,Set.of(live.id())),
                "value-assignment:view",new ObjectAccess(false,Set.of(rule.id()))));
        assertDoesNotThrow(()->ReferenceAccess.requireAssignments(scoped,base,base,live.id(),trade()));
        assertThrows(SafeFailure.class,()->ReferenceAccess.requireAssignments(scoped,base,base,null,trade(request)));
    }

    @Test void removedReferenceStillRequiresOriginalPermission() {
        var validation=new ConfigurationType<>(ConfigurationKind.CEL,"value-validation",Document.class,1,true,true);
        var trade=new ConfigurationType<>(ConfigurationKind.TRADE,"apis",Document.class,1,true,true);
        var rule=new ConfigurationItem<>(UUID.randomUUID(),UUID.randomUUID(),1,validation,"VAL-COM-001",
                new Document("검증",true,List.of()),null,"validation");
        var live=new ConfigurationItem<>(UUID.randomUUID(),UUID.randomUUID(),1,trade,"TRX-COM-0001",
                new Document("거래",true,List.of(ConfigurationLink.to("REQUEST",ConfigurationKind.CEL,rule.code()))),null,"live");
        var latest=new ConfigurationItem<>(live.id(),UUID.randomUUID(),2,trade,live.code(),
                new Document("거래",true,List.of()),null,"rejected");
        var base=new ConfigurationSnapshot(Map.<UUID,ConfigurationItem<?>>of(rule.id(),rule,live.id(),live),Map.of());
        var editor=new ManagementActor(UUID.randomUUID(),"editor",UUID.randomUUID(),"TEST",
                Set.of("apis:view","apis:edit","apis:request"),"review");
        assertThrows(SafeFailure.class,()->ReferenceAccess.requirePrevious(editor,base,latest));
        var scoped=new ManagementActor(editor.userId(),editor.login(),editor.sessionId(),editor.environment(),
                editor.permissions(),editor.correlation(),Map.<String,ObjectAccess>of(
                "value-validation:view",new ObjectAccess(false,Set.of(rule.id()))));
        assertDoesNotThrow(()->ReferenceAccess.requirePrevious(scoped,base,latest));
    }
}
