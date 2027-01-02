package io.utililabs.jag.transaction.journal;

import io.utililabs.jag.transaction.DispatchLedger.Attempt;
import io.utililabs.jag.transaction.DispatchLedger.Receipt;
import io.utililabs.jag.transaction.DispatchLedger.Result;
import java.util.Objects;
import java.util.UUID;

/** 기동 회차와 단조 증가 순번을 붙인 버전 1 저널 메시지다. 재전달할 때 식별자를 새로 만들지 않는다. */
public record JournalRecord(int format, UUID nodeId, String nodeName, UUID bootId, long sequence, Kind kind,
                            Receipt receipt, Attempt attempt, Result result) {
    /** 예약·송신·적재가 공통으로 적용하는 한 건의 최대 크기다. */
    public static final int MAX_BYTES = 64 * 1024;

    /** 송신 권위 기록과 최종 결과 및 송신 전 거절을 구분한다. */
    public enum Kind { CONFIRM, SETTLE, REJECT, DELIVERED }

    /** 처리할 수 없는 형식이나 종류별 필수 정보가 빠진 메시지는 정상으로 확인하지 않는다. */
    public JournalRecord {
        Objects.requireNonNull(nodeId);
        Objects.requireNonNull(bootId);
        Objects.requireNonNull(kind);
        Objects.requireNonNull(receipt.txId());
        Objects.requireNonNull(receipt.receivedAt());
        Objects.requireNonNull(receipt.snapshot());
        Objects.requireNonNull(receipt.environment());
        Objects.requireNonNull(receipt.correlation());
        Objects.requireNonNull(receipt.method());
        if (attempt != null) {
            Objects.requireNonNull(attempt.id());
            Objects.requireNonNull(attempt.endpoint());
            Objects.requireNonNull(attempt.confirmedAt());
        }
        if (result != null) {
            Objects.requireNonNull(result.completedAt());
            Objects.requireNonNull(result.state());
        }
        if (format != 1 || nodeName.isBlank() || sequence < 1
                || (kind == Kind.CONFIRM) != (result == null)
                || kind == Kind.CONFIRM && attempt == null
                || kind == Kind.DELIVERED && (result == null || result.responseCompletedAt() == null)
                || kind == Kind.REJECT && (attempt != null || result == null || result.state() != io.utililabs.jag.transaction.DispatchLedger.State.REJECTED)
                || attempt != null && attempt.number() <= 0
                || attempt != null && receipt.route() == null) {
            throw new IllegalArgumentException("저널 형식과 필수 값을 확인하세요.");
        }
    }
}
