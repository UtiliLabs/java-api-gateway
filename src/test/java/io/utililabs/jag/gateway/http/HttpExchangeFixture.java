package io.utililabs.jag.gateway.http;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.shared.SourceNetworks;
import io.utililabs.jag.apicatalog.HttpRouteIndex;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.gateway.HttpRoutePlans;
import io.utililabs.jag.gateway.core.ExecutionPlan;
import io.utililabs.jag.shared.TransactionIdGenerator;
import java.net.URI;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** 실제 경로 색인과 송수신 풀을 조립하는 시험 전용 설정이다. 대상 포트는 시험 서버가 고른다. */
final class HttpExchangeFixture {
    private HttpExchangeFixture() {}

    static LocalNode node() {
        var node = new LocalNode();
        node.join(new NodeIdentity(UUID.randomUUID(), "test1", UUID.randomUUID(), 1),
                new TransactionIdGenerator("000001", 1, ZoneOffset.UTC, System.currentTimeMillis(),
                        System::currentTimeMillis, time -> time + 60_000));
        node.transactions().configureGid(new io.utililabs.jag.shared.GidFormat("JAG0000001","{yyyyMMddHHmmssSSS}{CODE}{SEQ:5}",1));
        return node;
    }

    static ConfigurationSnapshot snapshot(int port) {
        return snapshot(port,true,true);
    }

    static ConfigurationSnapshot snapshot(int port,boolean sourceEnabled,boolean targetEnabled) {
        var inbound = new HttpServerChannel("IN01", "수신", true, "127.0.0.1", 8443,
                "HTTPS", "NONE", "HTTP1", 1024, 8192, List.of());
        var server = new HttpClientChannel.Endpoint(UUID.randomUUID(), true,
                URI.create("http://127.0.0.1:" + port), 1, 1);
        var outbound = new HttpClientChannel("OUT01", "송신", true,
                HttpClientChannel.Balance.FAILOVER, 500, 2000, 3000, 200, 1, List.<HttpClientChannel.Endpoint>of(server));
        var adapter = new ConfigurationItem<>(UUID.randomUUID(), UUID.randomUUID(), 1,
                AdapterDocument.TYPE, "ADH-0001", new AdapterDocument("연계", true, AdapterDocument.Protocol.HTTP,
                        List.<AdapterDocument.Channel>of(inbound, outbound)), null, "test");
        var source = new TradeDocument.ChannelRef(adapter.code(), inbound.key());
        var trade = new TradeDocument("왕복", true, List.<TradeDocument.ChannelRef>of(source),
                new TradeDocument.ChannelRef(adapter.code(), outbound.key()), "/orders/{id}", Set.of("POST"),
                "/copy/{id}", TradeDocument.Transfer.GENERAL, 512, 512, 5000);
        var api = new ConfigurationItem<>(UUID.randomUUID(), UUID.randomUUID(), 1, TradeDocument.TYPE,
                "TRX-ORD-0001", trade, null, "test");
        var plan = new ExecutionPlan(api.code(), api.version(), trade, source, adapter.version(),
                inbound, new SourceNetworks(List.of()), adapter.version(), outbound,
                io.utililabs.jag.policy.RequestTracePlan.EMPTY,sourceEnabled,targetEnabled);
        var index = new HttpRouteIndex<ExecutionPlan>(List.<HttpRouteIndex.Route<ExecutionPlan>>of(new HttpRouteIndex.Route<ExecutionPlan>(
                inbound.connector(), "POST", trade.inboundPath(), plan)));
        return new ConfigurationSnapshot(Map.<UUID,ConfigurationItem<?>>of(api.id(), api, adapter.id(), adapter),
                Map.<Class<?>,Object>of(HttpRoutePlans.Routes.class, new HttpRoutePlans.Routes(index))).released(UUID.randomUUID(), 1);
    }
}
