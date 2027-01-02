package io.utililabs.jag.configuration;

import java.util.Objects;

/** 수신 통신 설정에서 승인한 추출 항목과 거래 로그의 고정 목적지를 연결한다. SQL 식별자를 입력받지 않는다. */
public record TraceBinding(String item,Field field,Storage storage) {
    /** GID만 후보 우선순위를 허용한다. */
    public enum Field { GID, EID, INFO1, INFO2, INFO3, INFO4, INFO5 }
    /** 미연결은 미수집이다. 마스킹은 저널에 쓰기 전에 수행한다. */
    public enum Storage { OFF, MASKED, PLAIN }

    /** 마스킹된 GID는 시스템 간 연결 키가 될 수 없다. */
    public TraceBinding {
        ConfigurationCode.require(item);
        Objects.requireNonNull(field);
        Objects.requireNonNull(storage);
        if ((field==Field.GID || field==Field.EID) && storage==Storage.MASKED)
            throw new IllegalArgumentException("GID와 EID는 원본 유지 또는 미수집을 선택하세요.");
    }
}
