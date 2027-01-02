package io.utililabs.jag.gateway;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.apicatalog.HttpRouteIndex;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.configuration.SnapshotContributor;
import io.utililabs.jag.configuration.SnapshotDraft;
import io.utililabs.jag.gateway.core.ExecutionPlan;
import io.utililabs.jag.gateway.core.TradeLinkValidator;
import java.util.ArrayList;
import java.util.List;

/** 관리 평면의 후보 검사와 업무 노드의 수신 경로 준비가 같은 색인과 통신 설정 검증을 쓴다. */
public final class HttpRoutePlans implements SnapshotContributor<HttpRoutePlans.Routes> {
    private final NodeSettings node;

    /** 실행 노드에서는 배포 시 실제 업무 포트와 수신 설정을 대조한다. */
    public HttpRoutePlans(NodeSettings node) {
        this.node = node;
    }

    /** 실행할 때마다 활성 구성에서 찾아 쓰는 불변 색인이다. */
    public record Routes(HttpRouteIndex<ExecutionPlan> index) {}

    /** 같은 결과를 별도 컴파일러가 중복 등록하지 못하게 타입으로 식별한다. */
    @Override
    public Class<@NonNull Routes> part() {
        return Routes.class;
    }

    /** 참조·경로·메서드·실제 수신 포트 중 하나라도 틀리면 준비 단계에서 전환을 차단한다. */
    @Override
    public Routes contribute(SnapshotDraft draft) {
        var codes = draft.part(CodeBook.class);
        for (var adapter : draft.all(AdapterDocument.TYPE)) {
            if (!adapter.document().enabled()) continue;
            for (var channel : adapter.document().channels()) {
                if (!(channel instanceof HttpServerChannel server) || !server.enabled()) continue;
                if (node.gateway() && node.connectors().stream().noneMatch(c -> matches(c, server))) {
                    draft.reject(adapter, "업무 Connector 주소·전송 방식·인증서 요청 정책과 수신 설정이 다릅니다.");
                }
            }
        }
        var validator = new TradeLinkValidator(draft);
        var routes = new ArrayList<HttpRouteIndex.Route<ExecutionPlan>>();
        var plans = new ArrayList<ExecutionPlan>();
        var trades = draft.all(TradeDocument.TYPE);
        for (var item : trades) {
            var trade = item.document();
            if (!trade.enabled()) continue;
            if (!codes.codes("HTTP_METHOD").containsAll(trade.methods())
                    || !codes.codes("API_TRANSFER").contains(trade.transfer().name())) {
                draft.reject(item, "사용할 수 없는 HTTP 메서드나 전송 유형입니다.");
                continue;
            }
            try {
                for (var plan : validator.resolve(item)) {
                    plans.add(plan);
                    for (var method : trade.methods()) {
                        routes.add(new HttpRouteIndex.Route<>(plan.receiver().connector(), method, trade.inboundPath(), plan));
                    }
                }
            } catch (IllegalArgumentException invalid) {
                draft.reject(item, invalid.getMessage());
            }
        }
        validator.checkGraph(plans, node.contextPath() + "/gateway");
        try {
            return new Routes(new HttpRouteIndex<>(routes));
        } catch (HttpRouteIndex.Conflict conflict) {
            // 후보에 거절 사유를 남기면 SnapshotCompiler가 결과를 게시하지 않는다.
            draft.reject(draft.find(TradeDocument.TYPE, ((ExecutionPlan) conflict.plan()).code()).orElseThrow(), conflict.getMessage());
            return new Routes(new HttpRouteIndex<>(List.of()));
        }
    }

    private static boolean matches(NodeSettings.Connector connector, HttpServerChannel channel) {
        return connector.host().equalsIgnoreCase(channel.host()) && connector.port() == channel.port()
                && connector.scheme().equals(channel.scheme()) && connector.clientCertificate().equals(channel.clientCertificate());
    }
}
