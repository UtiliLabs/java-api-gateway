package io.utililabs.jag.adapter.http;

import io.utililabs.jag.adapter.HttpTarget;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.apache.hc.client5.http.classic.methods.HttpUriRequestBase;
import org.apache.hc.core5.http.ClassicHttpResponse;

/** 응답 수명이 끝날 때까지 HC5 연결과 취소 타이머를 함께 소유한다. 본문은 한 스레드가 소비한다. */
final class HttpTargetResponse implements HttpTarget.Response {
    private final ClassicHttpResponse response;
    private final HttpUriRequestBase request;
    private final Runnable timeout;
    private boolean closed;

    HttpTargetResponse(ClassicHttpResponse response, HttpUriRequestBase request, Runnable timeout) {
        this.response = response;
        this.request = request;
        this.timeout = timeout;
    }

    @Override
    public int status() {
        return response.getCode();
    }

    @Override
    public Map<String, List<String>> headers() {
        var result = new TreeMap<String, List<String>>(String.CASE_INSENSITIVE_ORDER);
        for (var header : response.getHeaders()) {
            result.computeIfAbsent(header.getName(), ignored -> new ArrayList<>()).add(header.getValue());
        }
        return result;
    }

    @Override
    public long length() {
        var entity = response.getEntity();
        return entity == null ? 0 : entity.getContentLength();
    }

    @Override
    public InputStream body() throws IOException {
        var entity = response.getEntity();
        return entity == null ? InputStream.nullInputStream() : entity.getContent();
    }

    @Override
    public void cancel() {
        request.cancel();
    }

    @Override
    public void close() throws IOException {
        if (closed) return;
        closed = true;
        try {
            response.close();
        } finally {
            timeout.run();
        }
    }
}
