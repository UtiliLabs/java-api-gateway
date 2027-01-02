package io.utililabs.jag.configuration;

/** 편집 경합 검사에는 최신 번호를 쓰고, 반려·회수된 값은 운영 자료와 분리한다. */
public record ConfigurationHead<T extends ConfigurationDocument>(ConfigurationItem<T> latest,boolean dismissed) {
    /** 반려·회수된 값은 다시 제출하지 않는다. 최초 신청이 반려된 경우 기준 자료가 없다. */
    public ConfigurationItem<T> baseline(ConfigurationItem<T> active) {
        return dismissed ? active : latest;
    }

    /** 현재 운영본과 다른 미처리 변경을 새 신청에 섞지 않는다. */
    public boolean pending(ConfigurationItem<T> active) {
        return !dismissed && (active==null || !active.version().equals(latest.version()));
    }
}
