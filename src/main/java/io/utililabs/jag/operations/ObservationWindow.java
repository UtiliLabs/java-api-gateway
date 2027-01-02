package io.utililabs.jag.operations;

/** 실시간 대시보드에 반환하는 완료 구간의 길이와 개수다. 하단 상태의 최근 오류 5분과 분리한다. */
public enum ObservationWindow {
    M5(5), M10(10), M30(30), M60(60);

    /** 수집·저장·표시가 공유하는 표본 길이다. 화면 갱신 주기는 별도 운영 값이다. */
    public static final int SAMPLE_SECONDS = 5;
    private final int count;

    ObservationWindow(int minutes) {
        this.count = minutes * 60 / SAMPLE_SECONDS;
    }

    /** 한 구간의 초 수다. 기간이 길어져도 해상도를 유지한다. */
    public int seconds() { return SAMPLE_SECONDS; }

    /** 관측되지 않은 구간까지 포함한 고정 응답 길이다. */
    public int count() { return count; }
}
