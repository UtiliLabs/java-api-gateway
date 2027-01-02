package io.utililabs.jag.logconfig.policy;

import java.time.ZoneId;
import java.util.Set;

/** 환경 파일 로그의 일자별 보존·총량과 정리 시각이다. 자정 롤링은 정리 시각과 분리한다. */
public record FileDefaults(int retentionDays,long maxTotalBytes,int maxFiles,boolean compressed,
                           String cleanupTime,String timezone) {
    private static final Set<String> ZONES=ZoneId.getAvailableZoneIds();

    /** 파일 수·용량 무제한과 운영 시간대 누락은 허용하지 않는다. */
    public FileDefaults {
        if (retentionDays<1 || retentionDays>365 || maxTotalBytes<1_000_000_000L
                || maxTotalBytes>1_000_000_000_000L || maxFiles<1)
            throw new IllegalArgumentException("파일 보존 일수·용량·개수를 확인하세요.");
        validateSchedule(cleanupTime,timezone);
    }

    static void validateSchedule(String time,String zone) {
        if (time==null || !time.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]") || zone==null || !ZONES.contains(zone))
            throw new IllegalArgumentException("정리 시각과 시간대를 확인하세요.");
    }
}
