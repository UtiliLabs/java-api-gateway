package io.utililabs.jag.gateway;

import java.time.Instant;

/** 수신 경계에서 관측한 전송 메타데이터다. 헤더에 적힌 포트와 시각은 사용하지 않는다. */
public record Arrival(Instant at, long startedNanos, String connector, String method, String rawPath,
                      String rawQuery, long length, long headerBytes, String peer) {}
