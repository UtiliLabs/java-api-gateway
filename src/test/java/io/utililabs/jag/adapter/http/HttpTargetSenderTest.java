package io.utililabs.jag.adapter.http;

import com.sun.net.httpserver.HttpServer;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpTarget;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 격리된 루프백 서버에서 원본 전달·재전송 방지·단일 연결 반환을 확인한다. 외부 업무망을 쓰지 않는다. */
class HttpTargetSenderTest {
    @Test
    void slowPeerCannotKeepTheOnlyConnection() throws IOException {
        var unblock = new java.util.concurrent.CountDownLatch(1);
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 2);
        try {
            server.createContext("/slow", exchange -> {
                try (exchange) {
                    unblock.await(5, TimeUnit.SECONDS);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                }
            });
            server.createContext("/ready", exchange -> {
                try (exchange) {
                    exchange.sendResponseHeaders(204, -1);
                }
            });
            server.start();
            var base = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
            var endpoint = new HttpClientChannel.Endpoint(UUID.randomUUID(), true, base, 1, 1);
            var channel = new HttpClientChannel("OUT01", "지연", true, HttpClientChannel.Balance.FAILOVER,
                    500, 2500, 3000, 300, 1, List.<HttpClientChannel.Endpoint>of(endpoint));
            try (var timer = new HttpDeadlineWatch(1); var sender = new HttpTargetSender(channel, timer)) {
                var slow = new HttpTarget.Request(endpoint, base.resolve("/slow"), "GET", Map.of(), null, 0, () -> true);
                var failure = assertThrows(IOException.class, () -> sender.send(slow, () -> TimeUnit.MILLISECONDS.toNanos(250)));
                if (failure instanceof HttpTarget.NotSent stopped) assertTrue(stopped.timedOut());
                unblock.countDown();
                var ready = new HttpTarget.Request(endpoint, base.resolve("/ready"), "GET", Map.of(), null, 0, () -> true);
                try (var response = sender.send(ready, () -> TimeUnit.SECONDS.toNanos(3))) {
                    assertEquals(204, response.status());
                }
            } finally {
                unblock.countDown();
            }
        } finally {
            server.stop(0);
        }
    }

    @Test
    void preservesWireBodyAndDoesNotFollowRedirect() throws IOException {
        var calls = new AtomicInteger();
        var query = new AtomicReference<String>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 2);
        try {
            server.createContext("/", exchange -> {
                try (exchange) {
                    calls.incrementAndGet();
                    query.set(exchange.getRequestURI().getRawQuery());
                    var body = exchange.getRequestBody().readNBytes(16);
                    exchange.getResponseHeaders().set("Location", "/other");
                    exchange.sendResponseHeaders(307, body.length);
                    exchange.getResponseBody().write(body);
                }
            });
            server.start();
            var base = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
            var endpoint = new HttpClientChannel.Endpoint(UUID.randomUUID(), true, base, 1, 1);
            var channel = new HttpClientChannel("OUT01", "시험", true, HttpClientChannel.Balance.FAILOVER,
                    1000, 2000, 3000, 500, 1, List.<HttpClientChannel.Endpoint>of(endpoint));
            try (var timer = new HttpDeadlineWatch(1); var sender = new HttpTargetSender(channel, timer)) {
                byte[] bytes = {0, -1, 13, 10, -80, -95};
                for (long length : new long[] {bytes.length, -1}) {
                    var request = new HttpTarget.Request(endpoint, base.resolve("/echo?q=%2F+a"), "POST", Map.of(),
                            new ByteArrayInputStream(bytes), length, () -> true);
                    try (var response = sender.send(request, () -> TimeUnit.SECONDS.toNanos(4))) {
                        assertEquals(307, response.status());
                        assertArrayEquals(bytes, response.body().readNBytes(16));
                        assertEquals("q=%2F+a", query.get());
                    }
                }
                var withdrawn = new HttpTarget.Request(endpoint, base.resolve("/echo"), "GET", Map.of(), null, 0,
                        () -> false);
                assertThrows(HttpTarget.Withdrawn.class, () -> sender.send(withdrawn, () -> TimeUnit.SECONDS.toNanos(3)));
                var empty = new HttpTarget.Request(endpoint, base, "GET", Map.of(), null, 0, () -> true);
                var expired = assertThrows(HttpTarget.NotSent.class, () -> sender.send(empty, () -> 0L));
                assertTrue(expired.timedOut());
                var invalid = new HttpTarget.Request(endpoint, URI.create("http://other.invalid"), "GET", Map.of(), null, 0, () -> true);
                assertThrows(IllegalArgumentException.class, () -> sender.send(invalid, () -> 1L));
                assertEquals(2, calls.get());
            }
        } finally {
            server.stop(0);
        }
    }
}
