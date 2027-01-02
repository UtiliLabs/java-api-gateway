package io.utililabs.jag.operations.monitoring;

import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.operations.ObservationWindow;
import io.utililabs.jag.shared.SafeFailure;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;

/** 적용된 공통 코드 한 세대로 이력 파일 비용을 계산한다. DB 조회·파일 할당 전에 호출한다. */
public final class ObservationExportPolicy {
    private final CodeBook codes;

    /** 권한 확인 시점의 불변 스냅샷을 사용한다. */
    public ObservationExportPolicy(CodeBook codes) {
        this.codes = java.util.Objects.requireNonNull(codes);
    }

    /** 서버가 인가한 통신 설정당 소유 Adapter ID 하나를 받는다. 요청에 적힌 대상 수는 신뢰하지 않는다.
     * 범위나 비용이 한도를 넘으면 조회 전에 거절하고, 통과하면 헤더를 제외한 완료 표본 수를 반환한다. */
    public int check(Instant from, Instant to, Collection<String> owners, int nodes) {
        if (from == null || to == null || !from.isBefore(to) || nodes < 0 || owners == null
                || owners.stream().anyMatch(id -> id == null || id.isBlank())) throw invalid();
        boolean single = owners.stream().distinct().limit(2).count() == 1;
        int limit = Math.min(setting("HISTORY_MINUTES",1440),
                single ? setting("EXPORT_SINGLE_MINUTES",1440) : setting("EXPORT_MULTI_MINUTES",60));
        if (Duration.between(from,to).compareTo(Duration.ofMinutes(limit)) > 0) throw invalid();

        // 시작·종료 양쪽에 걸친 미완료 표본은 제외한다. 초 미만도 시작 경계를 올린다.
        int step = ObservationWindow.SAMPLE_SECONDS;
        long start = Math.floorDiv(from.getEpochSecond(),step);
        if (from.getNano()!=0 || Math.floorMod(from.getEpochSecond(),step)!=0) start++;
        long count = Math.floorDiv(to.getEpochSecond(),step)-start;
        // 각 지표 탭은 독립적으로 사용할 수 있게 시각 열을 하나씩 둔다.
        long columns = 8L+2L*owners.size()+4L*nodes;
        if (count <= 0 || owners.size() >= 16384 || nodes >= 16384 || (count+1)*columns > setting("EXPORT_CELLS",500000)) throw invalid();
        return Math.toIntExact(count);
    }

    private int setting(String key, int ceiling) {
        if (!codes.codes("DASHBOARD_POLICY").contains(key)) throw invalid();
        try {
            int value = Integer.parseInt(codes.name("DASHBOARD_POLICY",key));
            if (value < 1 || value > ceiling) throw invalid();
            return value;
        } catch (NumberFormatException e) {
            throw invalid();
        }
    }

    private static SafeFailure invalid() {
        return SafeFailure.invalid("range","내려받기 기간이나 선택한 통신 설정 수를 줄이세요.");
    }
}
