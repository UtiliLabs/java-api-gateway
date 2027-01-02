package io.utililabs.jag.notification.rule;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;

/** 실제와 모의 관측이 함께 쓰는 순수 판정이다. 발송·저장·시간 조회를 직접 수행하지 않는다. */
public final class AlertCondition {
    private AlertCondition() {}

    /** 검사 미사용은 관측 실패도 정상 복구도 아니다. */
    public enum Probe { SUCCESS, FAILURE, MISSING, DISABLED }
    /** 결측은 이전 사건의 진행 상태를 보존한다. */
    public enum Signal { OPEN, CLEAR, MISSING, BELOW }
    /** 실제 송신 여부는 전달기에 맡긴다. 억제와 복구 알림 미사용을 구분한다. */
    public enum Action { NONE, OPEN, SUPPRESSED, REPEAT, RECOVERY, CLOSED, UNOBSERVED, STALE, DISABLED }

    /** 수치형은 해당 구간의 최종 집계값을 사용한다. 단위나 지표가 다른 값은 허용하지 않는다. */
    public record Sample(Instant observedAt,AlertEvent event,AlertEvent.Unit unit,AlertRule.Metric metric,
                         Long windowMs,Double value,Signal signal,List<Probe> probes) {
        /** 입력 전체의 크기 상한은 관리 API를 따르고 검사 배열은 변경되지 않도록 복사한다. */
        public Sample {
            Objects.requireNonNull(observedAt);
            Objects.requireNonNull(event);
            Objects.requireNonNull(unit);
            probes=probes==null ? List.of() : List.copyOf(probes);
        }
    }

    /** 단일 규칙 버전과 대상에 귀속된 이전 관측의 불변 상태다. */
    public record State(Instant observedAt,Instant openedAt,Instant lastNotice) {
        /** 정상 상태에는 열린 사건이 없다. 열려 있으면 최초 통지 시각 이후만 유효하다. */
        public State {
            if (openedAt==null ? lastNotice!=null : lastNotice==null || observedAt==null
                    || lastNotice.isBefore(openedAt) || lastNotice.isAfter(observedAt))
                throw new IllegalArgumentException("사건과 발송 시각을 확인하세요.");
        }
    }

    /** 결과는 최신 상태와 예상 전이 하나다. 누락된 반복 회차를 여러 건으로 되살리지 않는다. */
    public record Result(Action action,State next) {}

    /** 입력 관측 순서를 확인하고 동일 관측의 재전달로 사건을 중복 생성하지 않는다. */
    public static Result evaluate(AlertRule rule,State previous,Sample sample) {
        var now=sample.observedAt();
        var signal=signal(rule,sample);
        if (!rule.enabled()) return new Result(Action.DISABLED,previous);
        if (previous.observedAt()!=null && !now.isAfter(previous.observedAt()))
            return new Result(Action.STALE,previous);
        var held=new State(now,previous.openedAt(),previous.lastNotice());
        if (signal==Signal.MISSING) return new Result(Action.UNOBSERVED,held);
        if (signal==Signal.BELOW) return new Result(Action.NONE,held);
        if (signal==Signal.CLEAR) {
            Action action=Action.NONE;
            if (previous.openedAt()!=null) action=rule.recovery()?Action.RECOVERY:Action.CLOSED;
            return new Result(action,new State(now,null,null));
        }
        if (previous.openedAt()==null) return new Result(Action.OPEN,new State(now,now,now));
        var repeat=rule.repeatIntervalMs();
        if (repeat!=null && Duration.between(previous.lastNotice(),now).compareTo(Duration.ofMillis(repeat))>=0)
            return new Result(Action.REPEAT,new State(now,previous.openedAt(),now));
        // 중복 감지 억제와 사용자가 선택한 지속 반복은 별개다. 창이 지나도 반복 미사용이면 추가 발송하지 않는다.
        boolean duplicate=Duration.between(previous.lastNotice(),now).compareTo(Duration.ofMillis(rule.suppressionMs()))<0;
        return new Result(duplicate?Action.SUPPRESSED:Action.NONE,held);
    }

    static Signal signal(AlertRule rule,Sample sample) {
        var event=rule.event();
        if (event!=sample.event() || event.unit()!=sample.unit() || sample.metric()!=rule.metric()
                || !Objects.equals(rule.windowMs(),sample.windowMs()))
            throw new IllegalArgumentException("이벤트·관측 단위·지표·측정 기간을 확인하세요.");
        if (sample.signal()==Signal.MISSING && sample.value()==null && sample.probes().isEmpty())
            return Signal.MISSING;
        return switch (sample.unit()) {
            case EVENT -> {
                if (sample.value()!=null || !sample.probes().isEmpty() || sample.signal()==null || sample.signal()==Signal.BELOW)
                    throw new IllegalArgumentException("상태 전이만 입력하세요.");
                yield sample.signal();
            }
            case PROBE -> probes(rule,sample);
            default -> numeric(rule,sample);
        };
    }

    private static Signal probes(AlertRule rule,Sample sample) {
        if (sample.signal()!=null || sample.value()!=null || sample.probes().isEmpty())
            throw new IllegalArgumentException("시간순 Health 검사 결과가 필요합니다.");
        int count=0;
        for (var probe:sample.probes()) {
            if (probe==Probe.SUCCESS) count=0;
            else if (probe==Probe.FAILURE) count++;
        }
        return switch (sample.probes().getLast()) {
            case MISSING,DISABLED -> Signal.MISSING;
            case SUCCESS -> Signal.CLEAR;
            case FAILURE -> count>=rule.threshold()?Signal.OPEN:Signal.BELOW;
        };
    }

    private static Signal numeric(AlertRule rule,Sample sample) {
        var value=sample.value();
        if (sample.signal()!=null || !sample.probes().isEmpty() || value==null || !Double.isFinite(value)
                || value<0 || sample.unit()==AlertEvent.Unit.PERCENT && value>100
                || sample.unit()==AlertEvent.Unit.COUNT && value!=Math.rint(value))
            throw new IllegalArgumentException("지표 단위에 맞는 관측값을 입력하세요.");
        boolean open=rule.event().lower()?value<=rule.threshold():value>=rule.threshold();
        return open?Signal.OPEN:Signal.CLEAR;
    }
}
