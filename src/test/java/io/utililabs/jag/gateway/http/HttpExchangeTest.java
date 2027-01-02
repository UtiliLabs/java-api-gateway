package io.utililabs.jag.gateway.http;

import com.sun.net.httpserver.HttpServer;
import io.utililabs.jag.adapter.HttpChannels;
import io.utililabs.jag.apicatalog.TradeAccess;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.gateway.core.BodyBudget;
import io.utililabs.jag.gateway.core.DefaultExchangeEngine;
import io.utililabs.jag.transaction.DispatchLedger;
import java.net.InetSocketAddress;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.server.mvc.handler.ProxyExchangeHandlerFunction;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.context.support.GenericWebApplicationContext;
import org.springframework.web.servlet.DispatcherServlet;
import org.springframework.web.servlet.function.ServerRequest;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 서블릿·인가·저널은 대역이며 SCG 함수와 HC5는 실제 루프백 서버에 연결한다. */
class HttpExchangeTest {
    @Test
    void deniedOrMissingAuthorityDoesNotContactTarget() throws Exception {
        var calls = new AtomicInteger();
        var captured = new AtomicReference<String>();
        var target = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 2);
        try (var channels = new HttpChannels(1); var app = new GenericWebApplicationContext()) {
            target.createContext("/", exchange -> {
                try (exchange) {
                    calls.incrementAndGet();
                    captured.set(exchange.getRequestURI().toASCIIString());
                    byte[] body = exchange.getRequestBody().readNBytes(512);
                    exchange.getResponseHeaders().add("X-Order", "one");
                    exchange.sendResponseHeaders(201, body.length);
                    exchange.getResponseBody().write(body);
                }
            });
            target.start();
            var snapshot = HttpExchangeFixture.snapshot(target.getAddress().getPort());
            var prepared = channels.prepare(ConfigurationSnapshot.EMPTY, snapshot);
            prepared.activate();
            prepared.published();
            var ledger = mock(DispatchLedger.class);
            var releases = new AtomicInteger();
            when(ledger.reserve()).thenAnswer(_ -> {
                DispatchLedger.Reservation slot = mock(DispatchLedger.Reservation.class);
                when(slot.admit()).thenReturn(true);
                doAnswer(_ -> releases.incrementAndGet()).when(slot).close();
                return slot;
            });
            var engine = new DefaultExchangeEngine(HttpExchangeFixture.node(), "TEST", ledger, channels, new BodyBudget(8192));
            app.registerBean(JagProxyExchange.class, () -> new JagProxyExchange(engine));
            app.registerBean(ProxyExchangeHandlerFunction.class);
            app.refresh();
            var reads = new AtomicInteger();
            var decision = new AtomicReference<>(TradeAccess.Decision.DENIED);
            var clientId = java.util.UUID.randomUUID();
            TradeAccess authority = (_, _, _, _) -> decision.get() == TradeAccess.Decision.GRANTED
                    ? new TradeAccess.Result(decision.get(), clientId, () -> decision.get() == TradeAccess.Decision.GRANTED)
                    : TradeAccess.Result.reject(decision.get());
            var router = new SnapshotRouterFunction(() -> {
                reads.incrementAndGet();
                return snapshot;
            }, engine, new ExchangeFilter(engine, Optional.of(authority)));
            byte[] bytes = {0, -1, 13, 10, -80, -95};
            assertEquals(403, send(app, router, bytes).getStatus());
            decision.set(TradeAccess.Decision.UNAVAILABLE);
            assertEquals(503, send(app, router, bytes).getStatus());
            assertEquals(0, calls.get());
            verify(ledger, never()).confirm(any(), any(), anyLong());
            decision.set(TradeAccess.Decision.GRANTED);
            // 수신·송신 중지 모두 유효한 인증을 거친 후에도 대상이나 송신 저널에 도달하면 안 된다.
            for (boolean sourceEnabled:new boolean[]{false,true}) {
                var stopped = HttpExchangeFixture.snapshot(target.getAddress().getPort(),sourceEnabled,!sourceEnabled);
                var blocked = new SnapshotRouterFunction(() -> stopped,engine,new ExchangeFilter(engine,Optional.of(authority)));
                assertEquals(503,send(app,blocked,bytes).getStatus());
            }
            assertEquals(0,calls.get());
            verify(ledger,never()).confirm(any(),any(),anyLong());
            assertEquals(413, send(app, router, new byte[513]).getStatus());
            var response = send(app, router, bytes);
            assertEquals(201, response.getStatus());
            assertEquals("one", response.getHeader("X-Order"));
            assertArrayEquals(bytes, response.getContentAsByteArray());
            assertEquals("/copy/100?view=a%2Fb", captured.get());
            assertEquals(1, calls.get());
            assertEquals(4, reads.get());
            assertEquals(6, releases.get());
            verify(ledger).confirm(any(), any(), anyLong());
            verify(ledger, times(6)).settle(any(), nullable(DispatchLedger.Attempt.class), any(), anyLong());
            verify(ledger, times(6)).delivered(any(), nullable(DispatchLedger.Attempt.class), any(), anyLong());
        } finally {
            target.stop(0);
        }
    }

    private static MockHttpServletResponse send(GenericWebApplicationContext app,
            SnapshotRouterFunction router, byte[] bytes) throws Exception {
        var http = new MockHttpServletRequest("POST", "/gateway/orders/100");
        http.setAttribute(DispatcherServlet.WEB_APPLICATION_CONTEXT_ATTRIBUTE, app);
        http.setLocalAddr("127.0.0.1");
        http.setLocalPort(8443);
        http.setScheme("https");
        http.setSecure(true);
        http.setQueryString("view=a%2Fb");
        http.setContent(bytes);
        var converters = new java.util.ArrayList<org.springframework.http.converter.HttpMessageConverter<?>>();
        var request = ServerRequest.create(http, converters);
        var handler = router.route(request).orElseThrow();
        var output = new MockHttpServletResponse();
        handler.handle(request).writeTo(http, output, () -> converters);
        return output;
    }
}
