package io.utililabs.jag.operations.control;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.operations.control.ControlTargets.Kind;
import io.utililabs.jag.operations.control.ControlTargets.Reference;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.SafeFailure;
import java.net.URI;
import org.jspecify.annotations.NonNull;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 하나의 송신 설정을 공유하는 두 거래 중 읽을 수 없는 거래의 노출을 막는다. */
class ControlTargetCatalogTest {
    private final UUID adapter=UUID.randomUUID();
    private final UUID endpoint=UUID.randomUUID();
    private final UUID visible=UUID.randomUUID();
    private final ObjectAccess restricted=new ObjectAccess(false,Set.of(adapter));

    private @NonNull ConfigurationItem<@NonNull TradeDocument> trade(UUID id,String code) {
        var source=new TradeDocument.ChannelRef("ADP-IN","in");
        var target=new TradeDocument.ChannelRef("ADP-OUT","out");
        var doc=new TradeDocument(code,true,List.<TradeDocument.ChannelRef>of(source),target,"/query",Set.of("GET"),null,
                TradeDocument.Transfer.GENERAL,0,0,1000);
        return new ConfigurationItem<>(id,UUID.randomUUID(),1,TradeDocument.TYPE,code,doc,null,"digest");
    }

    private ConfigurationSnapshot snapshot() {
        var peer=new HttpClientChannel.Endpoint(endpoint,true,URI.create("https://example.invalid"),0,1);
        var channel=new HttpClientChannel("out","송신",true,HttpClientChannel.Balance.FAILOVER,
                100,200,300,100,1,List.<HttpClientChannel.Endpoint>of(peer));
        var doc=new AdapterDocument("업무",true,AdapterDocument.Protocol.HTTP,List.<AdapterDocument.Channel>of(channel));
        var item=new ConfigurationItem<>(adapter,UUID.randomUUID(),1,AdapterDocument.TYPE,"ADP-OUT",doc,null,"digest");
        var hidden=UUID.randomUUID();
        return new ConfigurationSnapshot(Map.<UUID,ConfigurationItem<?>>of(adapter,item,visible,trade(visible,"TRX-01"),
                hidden,trade(hidden,"TRX-02")),Map.of());
    }

    @Test
    void overlapUsesOnlyOneRouteAndKeepsEndpointIdentity() {
        var base=snapshot();
        var api=new Reference(visible,null,null);
        var peer=new Reference(adapter,"out",endpoint);
        var channel=new Reference(adapter,"out",null);
        var fromApi=ControlOverlap.candidates(base,new ControlTargets(Kind.API,List.<Reference>of(api)));
        assertEquals(List.of(api,channel),fromApi);
        var fromPeer=ControlOverlap.candidates(base,new ControlTargets(Kind.ENDPOINT,List.<Reference>of(peer)));
        assertTrue(fromPeer.contains(api));
        assertTrue(fromPeer.contains(peer));
        assertFalse(fromPeer.contains(channel));
        assertEquals(3,fromPeer.size());
    }

    private ControlTargetCatalog catalog() {
        var actor=new ManagementActor(UUID.randomUUID(),"operator",UUID.randomUUID(),"TEST",Set.of(),"request",
                Map.<String,ObjectAccess>of("adapters:view",restricted,"apis:view",new ObjectAccess(false,Set.of(visible))));
        return new ControlTargetCatalog(snapshot(),actor);
    }

    @Test
    void choicesIntersectEditAndViewBeforeLimiting() {
        var all=new ObjectAccess(true,Set.of());
        var catalog=catalog();
        assertEquals(List.of("TRX-01"),catalog.choices(Kind.API,all,"trx",2).stream()
                .map(choice->choice.code()).toList());
        assertTrue(catalog.choices(Kind.API,all,"trx-02",1).isEmpty());
        assertTrue(catalog.choices(Kind.API,restricted,"",1).isEmpty());
        assertTrue(catalog.choices(Kind.SRC,restricted,"",1).isEmpty());
        assertEquals(endpoint,catalog.choices(Kind.ENDPOINT,restricted,endpoint.toString(),1)
                .getFirst().reference().endpoint());
    }

    @Test
    void onlyVisibleTradesAndSelectedEndpoint() {
        var selection=new ControlTargets(Kind.ENDPOINT,List.<Reference>of(new Reference(adapter,"out",endpoint)));
        var impact=catalog().inspect(selection,restricted);
        assertEquals(List.of("TRX-01"),impact.trades());
        assertEquals(selection.targets().getFirst(),impact.targets().getFirst().reference());
    }

    @Test
    void replacementRequiresTheSameGroupRevisionAndTargetsBeforeStart() {
        var group=UUID.randomUUID();
        var original=new MaintenanceSchedule.Previous(group,1);
        var peer=new Reference(adapter,"out",endpoint);
        var selected=new ControlTargets(Kind.ENDPOINT,List.<Reference>of(peer));
        var all=new ControlTargets(Kind.ALL,List.of());
        var begin=java.time.Instant.EPOCH;
        var period=new MaintenanceWindow(begin,begin.plusSeconds(60),"UTC");
        var scheduled=new MaintenanceSchedule.Status(group,1,"SCHEDULED",period,selected,true);
        original.verify(scheduled,selected);
        var started=new MaintenanceSchedule.Status(group,1,"SCHEDULED",period,selected,false);
        var canceled=new MaintenanceSchedule.Status(group,2,"CANCELED",period,selected,true);
        var changed=new MaintenanceSchedule.Previous(group,2);
        var other=new MaintenanceSchedule.Previous(UUID.randomUUID(),1);
        assertThrows(SafeFailure.class,()->original.verify(scheduled,all));
        assertThrows(SafeFailure.class,()->original.verify(started,selected));
        assertThrows(SafeFailure.class,()->changed.verify(canceled,selected));
        assertThrows(SafeFailure.class,()->changed.verify(scheduled,selected));
        assertThrows(SafeFailure.class,()->other.verify(scheduled,selected));
    }

    @Test
    void noImplicitAllOrPartialAuthorization() {
        var service=catalog();
        var all=new ControlTargets(Kind.ALL,List.of());
        var wrongDirection=new ControlTargets(Kind.SRC,List.<Reference>of(new Reference(adapter,"out",null)));
        var mixed=new ControlTargets(Kind.TGT,List.<Reference>of(new Reference(adapter,"out",null),
                new Reference(UUID.randomUUID(),"out",null)));
        assertThrows(SafeFailure.class,()->new ControlTargets(Kind.TGT,java.util.Collections.emptyList()));
        assertThrows(SafeFailure.class,()->service.inspect(all,restricted));
        assertThrows(SafeFailure.class,()->service.inspect(wrongDirection,restricted));
        assertThrows(SafeFailure.class,()->service.inspect(mixed,restricted));
    }
}
