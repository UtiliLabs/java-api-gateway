package io.utililabs.jag.transaction;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** 요청 흐름의 비고유 검색값이다. 거래 UID·인증 주체·멱등 키와 구분하며 원문을 진단 로그에 노출하지 않는다. */
@JsonIgnoreProperties("source")
public record FlowId(String value,@JsonIgnore boolean retained) {
    /** 수신과 자체 발급 모두 값만 기록한다. 기존 저널의 분류 필드는 역직렬화할 때 무시한다. */
    @JsonCreator(mode=JsonCreator.Mode.PROPERTIES)
    public FlowId(@JsonProperty("value") String value) { this(value,false); }

    /** DB와 전달 규격을 벗어난 값은 잘라 쓰지 않는다. */
    public FlowId {
        if (!valid(value)) throw new IllegalArgumentException("통합 추적 ID 형식이 올바르지 않습니다.");
    }

    /** 단일 비공백 값만 받는다. 위치별 허용 조건은 추출 규칙에서 추가 검사한다. */
    public static boolean valid(String value) {
        return value!=null && !value.isEmpty() && value.length()<=100
                && value.chars().noneMatch(c->Character.isISOControl(c) || Character.isWhitespace(c)
                    || Character.isSpaceChar(c) || Character.getType(c)==Character.FORMAT
                    || Character.isSurrogate((char)c));
    }

    /** 기존 흐름이 최우선이다. 수신 후보가 없거나 독립 실행이면 한 번만 발급한다. */
    public static FlowId start(FlowId parent,FlowId received,String issued) {
        if (parent!=null) return parent.inherited();
        return received!=null ? received : new FlowId(issued);
    }

    /** 재처리에서 기존 값을 덮어쓰지 않도록 실행 중에만 보호한다. */
    public FlowId inherited() { return retained ? this : new FlowId(value,true); }

    @Override public String toString() { return "GID"; }
}
