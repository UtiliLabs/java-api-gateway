package io.utililabs.jag.transaction.journal;

import java.io.IOException;

/** 로컬 내구 기록 계약이다. 정상 반환은 메모리 대기열 등록이 아닌 디스크 확정이다. */
public interface TransactionJournal {
    /** 제한 시간 안에 디스크 기록을 확인하지 못하면 예외로 통지한다. */
    void append(JournalRecord record, long remainingNanos) throws IOException;
}
