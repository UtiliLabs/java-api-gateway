package io.utililabs.jag.gateway.core;

import io.utililabs.jag.adapter.infrastructure.InternalState;
import java.net.http.HttpClient;
import java.sql.Connection;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;

/** 구조 검사 자체를 검증하는 잘못된 의존 예제. 바이트코드만 읽고 실행하지 않는다. */
public final class InvalidEngine {
    private InternalState internal;
    private Connection database;
    private HttpClient http;

    void violations() throws InterruptedException {
        // 세 종류의 계층 위반을 구조 검사 입력 바이트코드에 모두 남긴다.
        System.out.println(java.util.Arrays.asList(internal, database, http, new LinkedBlockingQueue<>()));
        Executors.newCachedThreadPool();
        Thread.sleep(1);
    }
}
