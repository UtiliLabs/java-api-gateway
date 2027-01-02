package io.utililabs.jag.shared;

import java.util.Objects;
import java.util.concurrent.Callable;
import org.slf4j.MDC;

/**
 * 거래 하나를 끝까지 따라가는 추적 값이다. 수신 방식과 관계없이 이 객체 하나를 쓰고 로그·기록·알림이 같은 값을 읽는다.
 *
 * @param id 거래 ID. 수신 첫 단계에서 발급한다
 * @param external 상대가 보낸 거래 ID. 없으면 null이다
 * @param execution 실행 건 ID. 스케줄·수동 실행이 아니면 null이다
 * @param parent 이 거래를 시작시킨 상위 거래. 없으면 null이다
 * @param origin 재처리한 원래 거래. 재처리가 아니면 null이다
 * @param node 처리 인스턴스 ID
 * @param recordId 레코드 식별자. 레코드 처리가 아니면 null이다
 * @param fileId 파일 식별자. 파일 처리가 아니면 null이다
 */
public record TransactionContext(String id, String external, String execution, String parent, String origin, String node,
                                 String recordId, String fileId) {
    /** 파일·레코드와 관계없는 거래의 문맥이다. */
    public TransactionContext(String id, String external, String execution, String parent, String origin, String node) {
        this(id, external, execution, parent, origin, node, null, null);
    }

    /** 거래 ID와 인스턴스 ID는 항상 있다. */
    public TransactionContext {
        Objects.requireNonNull(id);
        Objects.requireNonNull(node);
    }

    /** 수신한 새 거래의 문맥을 만든다. */
    public static TransactionContext received(String id, String node) {
        return new TransactionContext(id, null, null, null, null, node);
    }

    /** 전문에서 외부 거래 ID를 찾은 뒤의 문맥이다. */
    public TransactionContext external(String value) {
        return new TransactionContext(id, value, execution, parent, origin, node, recordId, fileId);
    }

    /** 현재 스레드의 모든 로그에 추적 값을 붙인다. try-with-resources로 닫아야 다음 거래의 로그에 섞이지 않는다. */
    public Scope attach() {
        var previous = MDC.getCopyOfContextMap();
        put("TX", id);
        put("EXT", external);
        put("EXEC", execution);
        put("PARENT", parent);
        put("ORIGIN", origin);
        put("INST", node);
        put("REC", recordId);
        put("FILE", fileId);
        return () -> {
            if (previous == null) {
                MDC.clear();
            } else {
                MDC.setContextMap(previous);
            }
        };
    }

    /** 다른 스레드로 넘길 작업에 같은 추적 값을 붙인다. */
    public Runnable wrap(Runnable task) {
        return () -> {
            try (var scope = attach()) {
                task.run();
            }
        };
    }

    /** 결과가 있는 작업에 같은 추적 값을 붙인다. */
    public <T> Callable<T> wrap(Callable<T> task) {
        return () -> {
            try (var scope = attach()) {
                return task.call();
            }
        };
    }

    private static void put(String key, String value) {
        if (value == null) {
            MDC.remove(key);
        } else {
            MDC.put(key, value);
        }
    }

    /** 로그에 붙인 값을 되돌린다. 검사 예외를 던지지 않는다. */
    @FunctionalInterface
    public interface Scope extends AutoCloseable {
        @Override
        void close();
    }
}
