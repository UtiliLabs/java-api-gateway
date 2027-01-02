package io.utililabs.jag.logconfig.policy;

import io.utililabs.jag.logconfig.policy.DatabaseCapture.Mode;
import java.util.Objects;

/** 환경의 상세 보호·최소 이력과 상세 보존·저널 부하 한도다. 최소 이력만 무기한(null)을 허용한다. */
public record DatabaseDefaults(Mode mode,Mode requiredMode,Integer historyRetentionDays,int retentionDays,
                               int maxBytes,String cleanupTime,String timezone,int loadIntervalSec,int loadBatchRows,
                               int loadDelayWarnSec,int journalWarnPct,int journalCriticalPct) {
    /** 보존 기간과 저널 경보의 조합까지 한 번에 검증한다. 범위는 관리 화면의 입력 계약과 같다. */
    public DatabaseDefaults {
        Objects.requireNonNull(mode);
        Objects.requireNonNull(requiredMode);
        if (requiredMode==Mode.OFF || mode!=Mode.OFF && requiredMode!=mode)
            throw new IllegalArgumentException("필수 상세 보호 방식이 올바르지 않습니다.");
        if (retentionDays<1 || retentionDays>365 || historyRetentionDays!=null
                && (historyRetentionDays<retentionDays || historyRetentionDays>3650))
            throw new IllegalArgumentException("상세 보존은 최소 이력 보존을 넘을 수 없습니다.");
        if (maxBytes<1 || maxBytes>1048576)
            throw new IllegalArgumentException("상세 수집 크기를 확인하세요.");
        FileDefaults.validateSchedule(cleanupTime,timezone);
        if (loadIntervalSec<1 || loadIntervalSec>60 || loadBatchRows<100 || loadBatchRows>10000
                || loadDelayWarnSec<Math.max(30,3*loadIntervalSec) || loadDelayWarnSec>3600
                || journalWarnPct<50 || journalWarnPct>80 || journalCriticalPct<Math.max(60,journalWarnPct+5)
                || journalCriticalPct>95)
            throw new IllegalArgumentException("저널 적재 주기·건수와 지연·사용률 경보 한도를 확인하세요.");
    }
}
