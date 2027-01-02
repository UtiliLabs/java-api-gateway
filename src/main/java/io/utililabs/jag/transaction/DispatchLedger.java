package io.utililabs.jag.transaction;

import io.utililabs.jag.shared.FlowId;
import io.utililabs.jag.shared.TraceInfo;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;

/** 실행 엔진이 송신 직전과 최종 결과 확정 시 사용하는 내구 기록 통로다. 본문이나 인증 값을 전달하지 않는다. */
public interface DispatchLedger {
    /** 거래 ID 발급 전에 필수 송신과 결과 기록의 여유를 확보한다. 접수할 수 없으면 null이다. */
    Reservation reserve();

    /** 최종 응답과 자원 정리 후 반납할 기록 예약이다. */
    interface Reservation extends AutoCloseable {
        /** 송신 진입 시 마감 예산으로 인계한다. 실패하면 거절 자리를 유지하고 대상에는 보내지 않는다. */
        boolean admit();

        /** 중복 반납해도 가용량은 한 번만 바뀐다. */
        @Override
        void close();
    }

    /** 접수 때 확정한 불변 식별 값이다. 미매칭 거래의 route는 null이다. */
    record Receipt(UUID txId, String correlation, Instant receivedAt, String method, String environment,
                   UUID snapshot, long generation, Route route, UUID clientId, FlowId flow, TraceInfo info) {
        /** 기존 저널 역직렬화는 누락된 flow를 null로 유지한다. 복구 시 새 GID를 만들지 않는다. */
        public Receipt(UUID txId, String correlation, Instant receivedAt, String method, String environment,
                       UUID snapshot, long generation, Route route, UUID clientId) {
            this(txId,correlation,receivedAt,method,environment,snapshot,generation,route,clientId,null,null);
        }

        /** 첫 기록 전 검증한 수신값으로만 대체한다. */
        public Receipt withFlow(FlowId selected,TraceInfo fields) {
            return new Receipt(txId,correlation,receivedAt,method,environment,snapshot,generation,route,clientId,
                    java.util.Objects.requireNonNull(selected),fields);
        }

        /** 수신 시점에는 아직 Client를 식별하지 않았다. */
        public Receipt(UUID txId, String correlation, Instant receivedAt, String method, String environment,
                       UUID snapshot, long generation, Route route) {
            this(txId, correlation, receivedAt, method, environment, snapshot, generation, route, null);
        }

        /** 첫 저널 기록 전 한 번만 검증한 Client를 고정한다. */
        public Receipt identify(UUID verified) {
            if (route == null || clientId != null) throw new IllegalStateException("거래 신원을 다시 지정할 수 없습니다.");
            return new Receipt(txId, correlation, receivedAt, method, environment, snapshot, generation, route,
                    java.util.Objects.requireNonNull(verified),flow,info);
        }
    }

    /** 사용한 설정의 내부 키와 업무 ID를 함께 고정한다. 송신 주소와 Query 원문은 포함하지 않는다. */
    record Route(UUID api, UUID version, String code, String name, String transfer,
                 UUID source, String sourceCode, String sourceChannel, UUID target, String targetCode,
                 String targetChannel, UUID targetVersion) {}

    /** 실제 송신을 허용하는 시도 한 건이다. 시도 ID와 순번은 재전달 때도 바뀌지 않는다. */
    record Attempt(UUID id, int number, UUID endpoint, Instant confirmedAt) {}

    /** 대상 결과와 호출자 응답을 구분한다. 응답이 완료되지 않았다면 응답 완료 시각과 소요는 모두 null이다. */
    record Result(State state, Integer targetStatus, int status, String error, Instant completedAt,
                  Instant responseCompletedAt, Long elapsedMillis, long requestBytes, long responseBytes,
                  @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                  UUID responsePolicyVersion) {
        /** 매핑하지 않은 응답과 기존 저널에는 별도의 정책 버전이 없다. */
        public Result(State state,Integer targetStatus,int status,String error,Instant completedAt,
                      Instant responseCompletedAt,Long elapsedMillis,long requestBytes,long responseBytes) {
            this(state,targetStatus,status,error,completedAt,responseCompletedAt,elapsedMillis,requestBytes,responseBytes,null);
        }

        /** 오류 응답 코드만으로 대상 처리 결과를 추측하지 않는다. */
        public Result {
            if ((responseCompletedAt == null) != (elapsedMillis == null) || requestBytes < 0 || responseBytes < 0
                    || elapsedMillis != null && elapsedMillis < 0) {
                throw new IllegalArgumentException("거래 시간·바이트 기록이 올바르지 않습니다.");
            }
        }
    }

    /** 업무 결과를 전달 상태와 분리한다. */
    enum State { SUCCESS, FAILED, REJECTED, UNKNOWN, PARTIAL }

    /** 반환되기 전에는 대상 호출을 시작하지 않는다. 실패하면 재전송하지 않는다. */
    void confirm(Receipt receipt, Attempt attempt, long remainingNanos) throws IOException;

    /** 응답 전 확정한 업무 결과를 바꾸지 않고 실제 응답 완료 시각만 후속 기록한다. */
    void delivered(Receipt receipt, Attempt attempt, Result result, long remainingNanos) throws IOException;

    /** 최종 결과 한 건을 내구 저장한다. 송신 전 거절이면 attempt는 null이다. */
    void settle(Receipt receipt, Attempt attempt, Result result, long remainingNanos) throws IOException;
}
