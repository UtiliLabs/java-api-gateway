package io.utililabs.jag.adapter;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.function.LongSupplier;
import java.util.function.Predicate;

/** 한 통신 설정에 고정된 HTTP 전송 경계다. 거래 판단과 재시도는 호출자가 소유한다. */
public interface HttpTarget extends AutoCloseable {
    /** 사용 가능한 등록 서버 하나를 고른다. 전부 제외되면 null이다. 주소를 외부 입력으로 받지 않는다. */
    HttpClientChannel.Endpoint select(Predicate<HttpClientChannel.Endpoint> available);

    /** 승인한 경로와 서버로 한 번만 보낸다. 송신 확정이 끝난 호출자만 호출하고 반환된 응답은 반드시 닫는다. */
    Response send(Request request, LongSupplier remainingNanos) throws IOException;

    /** 풀을 종료한다. 자원을 점유한 마지막 거래가 끝난 후 실행한다. */
    @Override
    void close() throws IOException;

    /** 필터가 정리한 다중 헤더와 원본 스트림이다. 길이를 모르면 -1, 본문 자체가 없으면 null이다. */
    record Request(HttpClientChannel.Endpoint endpoint, URI uri, String method, Map<String, List<String>> headers,
                   InputStream body, long length, java.util.function.BooleanSupplier permitted) {
        /** 연결 대기 중 권한 회수도 반영하도록 송신 직전 검사기를 필수로 받는다. */
        public Request {
            java.util.Objects.requireNonNull(permitted);
        }
    }

    /** 실제 쓰기 전에 송신 허가가 사라졌다. 연결 오류나 대상 처리 결과 불명과 구별한다. */
    final class Withdrawn extends IOException {
        @java.io.Serial private static final long serialVersionUID = 1L;
    }

    /** 실제 HTTP 송신 단계에 도달하지 못한 경우만 사용한다. 호출자는 이 예외만으로 재시도하지 않는다. */
    final class NotSent extends IOException {
        @java.io.Serial private static final long serialVersionUID = 1L;
        private final boolean timedOut;

        /** 근거가 된 연결·풀 실패를 원인으로 보존하되 응답이나 기록에는 노출하지 않는다. */
        public NotSent(boolean timedOut, Exception cause) {
            super("대상 송신 전 중단", cause);
            this.timedOut = timedOut;
        }

        /** 연결 또는 풀 대기 기한 초과 여부다. */
        public boolean timedOut() {
            return timedOut;
        }
    }

    /** 응답의 본문 소비와 취소 시점을 구분한다. 다운로드 도중 실패하면 먼저 취소하고 닫는다. */
    interface Response extends AutoCloseable {
        /** 대상이 보낸 상태 코드다. */
        int status();
        /** 같은 이름의 헤더도 값과 순서를 보존한다. */
        Map<String, List<String>> headers();
        /** 응답 본문 길이 미상은 -1이다. */
        long length();
        /** 응답 원본 스트림이다. 본문이 없는 상태는 빈 스트림을 반환한다. */
        InputStream body() throws IOException;
        /** 미소비 응답의 소켓을 중단한다. */
        void cancel();
        /** 응답과 제한 시각 감시를 반납한다. */
        @Override
        void close() throws IOException;
    }
}
