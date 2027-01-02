package io.utililabs.jag.gateway.core;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.shared.SourceNetworks;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.apicatalog.TradeDocument.ChannelRef;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.SnapshotDraft;
import io.utililabs.jag.policy.RequestTracePlan;
import io.utililabs.jag.policy.ValidationPlans;
import io.utililabs.jag.policy.AssignmentPlans;
import io.utililabs.jag.policy.AssignmentDocument;
import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValueItemDocument.Direction;
import java.net.URI;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 후보 전체에서 통신 설정 참조와 거래 간 재호출을 대조한다. 런타임에는 그래프를 다시 만들지 않는다. */
public final class TradeLinkValidator {
    private static final int MAX_DEPTH = 8;
    private final SnapshotDraft draft;
    private final io.utililabs.jag.policy.response.ResponsePlans responses;
    private final List<io.utililabs.jag.configuration.TraceBinding> defaultGids;
    private final Map<HttpServerChannel,RequestTracePlan> traces=new HashMap<>();
    private final Map<HttpServerChannel, SourceNetworks> networks = new HashMap<>();

    /** 스냅샷 준비 작업마다 하나를 생성한다. 다른 후보와 공유하지 않는다. */
    public TradeLinkValidator(SnapshotDraft draft) {
        this.draft = draft;
        responses=new io.utililabs.jag.policy.response.ResponsePlans(draft);
        defaultGids=io.utililabs.jag.policy.GidOrderDocument.resolve(draft);
    }

    private RequestTracePlan tracePlan(HttpServerChannel receiver) {
        if (defaultGids.isEmpty() || !receiver.inheritsGid())
            return RequestTracePlan.compile(draft,receiver.traceBindings());
        // GID의 기본 순서만 상속한다. EID·INFO 열은 해당 수신 설정에서 지정한 것만 유지한다.
        var effective=new ArrayList<>(defaultGids);
        effective.addAll(receiver.traceBindings());
        return RequestTracePlan.compile(draft,effective);
    }

    /** 같은 후보에 들어 있는 Adapter 버전과 설정 키를 묶는다. 상위 Adapter 중지는 경로를 보존하고 개별 통신 설정 중지는 거절한다. */
    public List<ExecutionPlan> resolve(ConfigurationItem<@NonNull TradeDocument> item) {
        var trade = item.document();
        trade.validatePaths();
        var required=trade.requiredScope();
        if (required!=null) {
            var server=draft.find(io.utililabs.jag.oauth.OAuthPolicyDocument.SERVER,required.server());
            if (server.isEmpty() || !server.get().id().equals(required.serverId()) || !server.get().document().enabled())
                throw new IllegalArgumentException("Scope를 발급하는 활성 인증 서버를 확인하세요.");
        }
        var destination = adapter(trade.target());
        if (!(channel(destination, trade.target()) instanceof HttpClientChannel sender)) {
            throw new IllegalArgumentException("송신 설정에 HTTP Client를 선택하세요.");
        }
        var request=validation(trade.requestValidation(),Direction.REQUEST,trade.transfer()==TradeDocument.Transfer.UPLOAD);
        var response=validation(trade.responseValidation(),Direction.RESPONSE,trade.transfer()==TradeDocument.Transfer.DOWNLOAD);
        var outbound=assignment(trade.requestAssignment(),Direction.REQUEST,trade.transfer()==TradeDocument.Transfer.UPLOAD);
        var inbound=assignment(trade.responseAssignment(),Direction.RESPONSE,trade.transfer()==TradeDocument.Transfer.DOWNLOAD);
        var responseInputs=RequestTracePlan.EMPTY.combined(response,inbound);
        var mapping=responses.forTrade(item.code(),trade.target());
        var plans = new ArrayList<ExecutionPlan>();
        for (var ref : trade.sources()) {
            var origin = adapter(ref);
            if (!(channel(origin, ref) instanceof HttpServerChannel receiver)) {
                throw new IllegalArgumentException("수신 설정에 HTTP Server를 선택하세요.");
            }
            plans.add(new ExecutionPlan(item.code(), item.version(), trade, ref, origin.version(),
                    receiver, networks.computeIfAbsent(receiver, key -> new SourceNetworks(key.allowedNetworks())),
                    destination.version(), sender,traces.computeIfAbsent(receiver,
                    this::tracePlan).combined(request,outbound),
                    origin.document().enabled(),destination.document().enabled(),request,response,outbound,inbound,responseInputs,mapping));
        }
        return plans;
    }

    private ValidationPlans.Bound validation(String code,Direction direction,boolean streaming) {
        if (code==null) return null;
        var rule=draft.find(ValidationDocument.TYPE,code).orElseThrow(()->new IllegalArgumentException("검증 규칙을 확인하세요."));
        var plan=draft.part(ValidationPlans.Compiled.class).plans().get(code);
        if (plan==null || !rule.document().enabled() || rule.document().direction()!=direction)
            throw new IllegalArgumentException("검증 규칙의 사용 여부와 요청·응답 방향을 확인하세요.");
        if (streaming && plan.inputs().needsBody())
            throw new IllegalArgumentException("파일을 흘려보내는 방향에는 본문 검증을 지정할 수 없습니다.");
        return plan;
    }

    private AssignmentPlans.Bound assignment(String code,Direction direction,boolean streaming) {
        if (code==null) return null;
        var rule=draft.find(AssignmentDocument.TYPE,code).orElseThrow(()->new IllegalArgumentException("값 설정을 확인하세요."));
        var plan=draft.part(AssignmentPlans.Compiled.class).plans().get(code);
        if (plan==null || !rule.document().enabled() || rule.document().direction()!=direction)
            throw new IllegalArgumentException("값 설정의 사용 여부와 요청·응답 방향을 확인하세요.");
        if (streaming && plan.needsBody())
            throw new IllegalArgumentException("파일을 흘려보내는 방향에는 본문 값 설정을 지정할 수 없습니다.");
        return plan;
    }

    private ConfigurationItem<@NonNull AdapterDocument> adapter(ChannelRef ref) {
        return draft.find(AdapterDocument.TYPE, ref.adapter())
                .orElseThrow(() -> new IllegalArgumentException("거래가 참조하는 Adapter가 없습니다."));
    }

    private static AdapterDocument.Channel channel(ConfigurationItem<@NonNull AdapterDocument> item, ChannelRef ref) {
        return item.document().channels().stream().filter(c -> c.key().equals(ref.channel()) && c.enabled()).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("사용 중인 통신 설정을 선택하세요."));
    }

    /** 수신 주소를 기준으로 내부 호출만 연결한다. 순환하거나 깊이가 8을 초과하면 후보 전체를 거절한다. */
    public void checkGraph(List<ExecutionPlan> plans, String prefix) {
        var listeners = new HashMap<Address, List<ExecutionPlan>>();
        var edges = new HashMap<String, Set<String>>();
        for (var plan : plans) {
            var channel = plan.receiver();
            listeners.computeIfAbsent(new Address(channel.host(), channel.port()), _ -> new ArrayList<>()).add(plan);
        }
        for (var plan : plans) {
            var trade = plan.trade();
            var next = edges.computeIfAbsent(plan.code(), _ -> new HashSet<>());
            for (var endpoint : plan.sender().endpoints()) {
                if (!endpoint.enabled()) continue;
                URI base = endpoint.base();
                var matches = listeners.get(Address.of(base));
                if (matches == null) continue;
                String path = plan.outboundPath(base);
                if (!path.startsWith(prefix + "/")) continue;
                String relative = path.substring(prefix.length());
                for (var target : matches) {
                    if (target.trade().reaches(relative, trade.methods())) next.add(target.code());
                }
            }
        }
        var depths = new HashMap<String, Integer>();
        for (var code : edges.keySet()) {
            if (depth(code, edges, depths, new HashSet<>()) > MAX_DEPTH) {
                draft.find(TradeDocument.TYPE, code).ifPresent(item ->
                        draft.reject(item, "TRADE_LINK_CYCLE 거래가 순환하거나 연결 깊이가 8을 초과합니다."));
            }
        }
    }

    private static int depth(String code, Map<String, Set<String>> edges, Map<String, Integer> depths, Set<String> path) {
        var known = depths.get(code);
        if (known != null) return known;
        if (path.size() >= MAX_DEPTH || !path.add(code)) return MAX_DEPTH + 1;
        int length = 1;
        for (String next : edges.getOrDefault(code, Set.of())) {
            length = Math.max(length, 1 + depth(next, edges, depths, path));
            if (length > MAX_DEPTH) break;
        }
        path.remove(code);
        // 깊이 제한으로 잘린 부분 경로를 다른 시작점의 확정 길이로 쓰지 않는다.
        if (length <= MAX_DEPTH) depths.put(code, length);
        return length;
    }

    private record Address(String host, int port) {
        private Address {
            host = host.toLowerCase(java.util.Locale.ROOT);
            if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);
            if (host.contains(":")) host = java.net.InetAddress.ofLiteral(host).getHostAddress();
        }

        static Address of(URI uri) {
            int port = uri.getPort() >= 0 ? uri.getPort() : "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
            return new Address(uri.getHost(), port);
        }
    }
}
