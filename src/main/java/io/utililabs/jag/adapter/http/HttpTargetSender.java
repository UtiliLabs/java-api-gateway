package io.utililabs.jag.adapter.http;

import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpClientChannel.Endpoint;
import io.utililabs.jag.adapter.HttpTarget;
import io.utililabs.jag.adapter.channel.TargetSelector;
import java.io.IOException;
import java.net.SocketTimeoutException;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;
import java.util.function.Predicate;
import org.apache.hc.client5.http.classic.methods.HttpUriRequestBase;
import org.apache.hc.client5.http.config.ConnectionConfig;
import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.config.TlsConfig;
import org.apache.hc.client5.http.ssl.DefaultClientTlsStrategy;
import org.apache.hc.client5.http.impl.ChainElement;
import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.core5.http.ConnectionRequestTimeoutException;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.client5.http.protocol.HttpClientContext;
import org.apache.hc.core5.http.HttpHost;
import org.apache.hc.core5.http.io.entity.InputStreamEntity;
import org.apache.hc.core5.pool.PoolConcurrencyPolicy;
import org.apache.hc.core5.util.Timeout;

/** 한 송신 통신 설정의 HC5 classic 풀이다. 요청 스레드에서 직접 실행하고 압축·쿠키·자동 재전송을 사용하지 않는다. */
public final class HttpTargetSender implements HttpTarget {
    private static final String PERMISSION = HttpTargetSender.class.getName() + ".permission";
    private static final String TRANSPORT_ENTERED = HttpTargetSender.class.getName() + ".transport";
    private final HttpClientChannel channel;
    private final TargetSelector selector;
    private final CloseableHttpClient client;
    private final HttpDeadlineWatch timer;
    private final Set<Endpoint> endpoints;

    /** 사용 중인 대상 수만큼 풀 상한을 계산한다. 타이머는 업무 노드가 공유하고 이 객체가 종료하지 않는다. */
    public HttpTargetSender(HttpClientChannel channel, HttpDeadlineWatch timer) {
        this.channel = channel;
        this.timer = timer;
        this.selector = new TargetSelector(channel);
        endpoints = channel.endpoints().stream().filter(element -> element.enabled()).collect(java.util.stream.Collectors.toUnmodifiableSet());
        int connections = Math.multiplyExact(channel.connectionsPerServer(), endpoints.size());
        var config = ConnectionConfig.custom().setConnectTimeout(Timeout.ofMilliseconds(channel.connectMillis()))
                .setSocketTimeout(Timeout.ofMilliseconds(channel.readMillis())).build();
        // 통신 설정마다 독립된 표준 TLS 전략을 쓴다. 연결 이후의 핸드셰이크도 전체 제한 시각을 넘지 못한다.
        var tls = TlsConfig.custom().setHandshakeTimeout(Timeout.ofMilliseconds(channel.readMillis())).build();
        var manager = PoolingHttpClientConnectionManagerBuilder.create()
                .setDefaultTlsConfig(tls).setTlsSocketStrategy(DefaultClientTlsStrategy.createDefault())
                .setDefaultConnectionConfig(config).setPoolConcurrencyPolicy(PoolConcurrencyPolicy.STRICT)
                .setMaxConnTotal(connections).setMaxConnPerRoute(channel.connectionsPerServer()).build();
        client = HttpClients.custom().setConnectionManager(manager).disableAutomaticRetries().disableRedirectHandling()
                .addExecInterceptorBefore(ChainElement.MAIN_TRANSPORT.name(), "jag-transport-start", (request, scope, chain) -> {
                    // 진입 후에는 상대가 받은 바이트를 알 수 없으므로 미송신으로 단정하지 않는다.
                    // DNS·풀 대기·TLS 협상 동안 바뀐 상태를 원격 조회 없이 마지막으로 확인한다.
                    var check = scope.clientContext.getAttribute(PERMISSION);
                    if (!(check instanceof java.util.function.BooleanSupplier allowed) || !allowed.getAsBoolean()) {
                        throw new Withdrawn();
                    }
                    scope.clientContext.setAttribute(TRANSPORT_ENTERED, Boolean.TRUE);
                    return chain.proceed(request, scope);
                })
                .disableCookieManagement().disableContentCompression().disableAuthCaching().disableDefaultUserAgent().build();
    }

    @Override
    public Endpoint select(Predicate<Endpoint> available) {
        return selector.select(available);
    }

    @Override
    public Response send(Request request, LongSupplier remainingNanos) throws IOException {
        var uri = request.uri();
        var base = request.endpoint().base();
        if (!endpoints.contains(request.endpoint()) || !base.getScheme().equalsIgnoreCase(uri.getScheme())
                || !base.getRawAuthority().equalsIgnoreCase(uri.getRawAuthority()) || uri.getRawFragment() != null) {
            throw new IllegalArgumentException("등록 대상과 송신 주소가 다릅니다.");
        }
        long remaining = Math.min(remainingNanos.getAsLong(), TimeUnit.MILLISECONDS.toNanos(channel.totalMillis()));
        if (remaining <= 0) throw new NotSent(true, new SocketTimeoutException("송신 제한 시간 초과"));
        long millis = Math.max(1L, TimeUnit.NANOSECONDS.toMillis(remaining));
        var outbound = new HttpUriRequestBase(request.method(), uri);
        outbound.setConfig(RequestConfig.custom()
                .setConnectionRequestTimeout(Timeout.ofMilliseconds(Math.min(millis, channel.poolWaitMillis())))
                .setResponseTimeout(Timeout.ofMilliseconds(Math.min(millis, channel.readMillis())))
                .setHardCancellationEnabled(true).setAuthenticationEnabled(false).build());
        request.headers().forEach((name, values) -> values.forEach(value -> outbound.addHeader(name, value)));
        if (request.body() != null) outbound.setEntity(new InputStreamEntity(request.body(), request.length(), null));
        // 제한 시각은 풀 대기부터 응답 본문을 모두 읽을 때까지다. 응답 헤더 도착만으로 해제하지 않는다.
        var context = HttpClientContext.create();
        context.setAttribute(PERMISSION, request.permitted());
        Runnable timeout;
        try {
            timeout = timer.arm(outbound::cancel, remaining);
        } catch (IOException | RuntimeException rejected) {
            throw new NotSent(false, rejected);
        }
        boolean opened = false;
        try {
            var reply = client.executeOpen(HttpHost.create(uri), outbound, context);
            var response = new HttpTargetResponse(reply, outbound, timeout);
            opened = true;
            return response;
        } catch (IOException | RuntimeException failure) {
            if (failure instanceof Withdrawn withdrawn) throw withdrawn;
            boolean late = outbound.isCancelled() || failure instanceof SocketTimeoutException
                    || failure instanceof ConnectionRequestTimeoutException || remainingNanos.getAsLong() == 0;
            if (context.getAttribute(TRANSPORT_ENTERED) == null) throw new NotSent(late, failure);
            if (late && !(failure instanceof SocketTimeoutException)) {
                var expired = new SocketTimeoutException("송신 제한 시간 초과");
                expired.initCause(failure);
                throw expired;
            }
            throw failure;
        } finally {
            if (!opened) {
                timeout.run();
                outbound.cancel();
            }
        }
    }

    @Override
    public void close() throws IOException {
        client.close();
    }
}
