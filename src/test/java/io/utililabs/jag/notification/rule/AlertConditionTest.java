package io.utililabs.jag.notification.rule;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import static io.utililabs.jag.notification.rule.AlertCondition.*;
import static org.junit.jupiter.api.Assertions.*;

/** 최종 통합 단계에서 누락·중복·재전달과 복구·지속 반복을 구분하는지 확인한다. */
class AlertConditionTest {
    private static final State INITIAL=new State(null,null,null);

    private static AlertRule rule(Long repeat) {
        return new AlertRule("거래 응답 지연",true,AlertEvent.LATENCY,"NTF-OPS",AlertRule.Severity.WARN,
                AlertRule.Scope.API,"TRX-ORD-001",null,null,100,300000L,1800000L,repeat,true,null);
    }

    private static Sample latency(int second,double value) {
        return new Sample(Instant.ofEpochSecond(second),AlertEvent.LATENCY,AlertEvent.Unit.MILLISECOND,
                null,300000L,value,null,null);
    }

    @Test void duplicateOutsideWindowDoesNotEnableRepeats() {
        var rule=rule(null);
        var open=evaluate(rule,INITIAL,latency(0,100));
        assertEquals(Action.OPEN,open.action());
        assertEquals(Action.STALE,evaluate(rule,open.next(),latency(0,1)).action());
        assertEquals(Action.SUPPRESSED,evaluate(rule,open.next(),latency(1,100)).action());
        var held=evaluate(rule,open.next(),latency(2000,120));
        assertEquals(Action.NONE,held.action());
        var recovered=evaluate(rule,held.next(),latency(2001,99));
        assertEquals(Action.RECOVERY,recovered.action());
        assertEquals(Action.NONE,evaluate(rule,recovered.next(),latency(2002,90)).action());
    }

    @Test void repeatUsesLastNoticeAndNeverReplaysMissedIntervals() {
        var rule=rule(900000L);
        var open=evaluate(rule,INITIAL,latency(1,125));
        assertEquals(Action.SUPPRESSED,evaluate(rule,open.next(),latency(900,110)).action());
        var repeated=evaluate(rule,open.next(),latency(901,110));
        assertEquals(Action.REPEAT,repeated.action());
        var late=evaluate(rule,repeated.next(),latency(9000,110));
        assertEquals(Action.REPEAT,late.action());
        assertEquals(Action.SUPPRESSED,evaluate(rule,late.next(),latency(9001,110)).action());
    }

    private static Sample health(int second,Probe... probes) {
        return new Sample(Instant.ofEpochSecond(second),AlertEvent.HEALTH_FAIL,AlertEvent.Unit.PROBE,
                null,null,null,null,List.of(probes));
    }

    @Test void missingProbesNeverCauseAnIncidentOrRecovery() {
        var rule=new AlertRule("연결 장애",true,AlertEvent.HEALTH_FAIL,"NTF-OPS",AlertRule.Severity.CRITICAL,
                AlertRule.Scope.ALL,null,null,null,2,null,60000L,null,true,null);
        assertEquals(Action.NONE,evaluate(rule,INITIAL,health(1,Probe.MISSING,Probe.DISABLED,Probe.FAILURE)).action());
        var open=evaluate(rule,INITIAL,health(2,Probe.FAILURE,Probe.MISSING,Probe.FAILURE));
        assertEquals(Action.OPEN,open.action());
        var held=evaluate(rule,open.next(),health(3,Probe.DISABLED));
        assertEquals(Action.UNOBSERVED,held.action());
        assertEquals(open.next().openedAt(),held.next().openedAt());
        assertEquals(Action.RECOVERY,evaluate(rule,held.next(),health(4,Probe.SUCCESS)).action());
    }

    @Test void rejectWrongUnitAndNonFiniteNumbers() {
        var rule=rule(null);
        var nonfinite=latency(1,Double.NaN);
        assertThrows(IllegalArgumentException.class,()->evaluate(rule,INITIAL,nonfinite));
        var mismatch=new Sample(Instant.EPOCH,rule.event(),AlertEvent.Unit.COUNT,null,rule.windowMs(),1d,null,null);
        assertThrows(IllegalArgumentException.class,()->evaluate(rule,INITIAL,mismatch));
    }
}
