package io.utililabs.jag.notification.rule;

/** 고정된 관측 의미와 단위의 계약이다. 표시명·활성 여부는 ALERT_EVENT, 임계와 기간은 개별 규칙에서 정한다. */
public enum AlertEvent {
    HEALTH_FAIL(Unit.PROBE,false), AUTH_FAIL(Unit.COUNT,true), JOURNAL_LIMIT(Unit.PERCENT,false),
    LATENCY(Unit.MILLISECOND,true), ERROR_RATE(Unit.PERCENT,true), SYNC_FAIL, CERT_EXPIRING(Unit.DAY,false),
    TCP_POLL_FAIL, FILE_MISSING, FILE_SEND_FAIL, DB_FAIL, RECORD_ERRORS(Unit.COUNT,true), SRC_UPDATE_FAIL,
    SCHEDULE_MISSED, RUN_OVERTIME(Unit.MINUTE,false), PREDECESSOR_DELAY, RESULT_UNKNOWN,
    RESOURCE_LOW(Unit.PERCENT,true), DB_STORAGE(Unit.PERCENT,false), LOG_CLEANUP_FAIL;

    /** PROBE는 합계 대신 순서가 있는 Health 검사 결과를 사용한다. */
    public enum Unit { EVENT, PROBE, COUNT, PERCENT, MILLISECOND, DAY, MINUTE }

    private final Unit unit;
    private final boolean window;
    AlertEvent() { this(Unit.EVENT,false); }
    AlertEvent(Unit unit,boolean window) { this.unit=unit;this.window=window; }

    /** 범위 선택지와 서버 입력 검증에 같은 대상 규칙을 사용한다. */
    public boolean supports(AlertRule.Scope scope) {
        if (scope==AlertRule.Scope.ALL) return true;
        return switch (this) {
            case HEALTH_FAIL,TCP_POLL_FAIL -> scope==AlertRule.Scope.CHANNEL;
            case ERROR_RATE,LATENCY,RESULT_UNKNOWN -> true;
            case AUTH_FAIL -> scope==AlertRule.Scope.API;
            default -> false;
        };
    }

    /** 관측 단위는 운영자가 변경하는 표시명과 독립이다. */
    public Unit unit() { return unit; }

    /** 합계 또는 지표를 측정하는 기간이 필요한지 반환한다. */
    public boolean window() { return window; }

    /** 인증서 만료는 남은 일수가 적을 때, 다른 수치형은 임계 이상일 때 장애다. */
    public boolean lower() { return this==CERT_EXPIRING; }
}
