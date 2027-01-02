package io.utililabs.jag.transaction;

import java.util.Objects;

/** 요청 흐름의 비고유 검색값이다. 거래 UID·인증 주체·멱등 키와 구분하며 원문을 진단 로그에 노출하지 않는다. */
public record FlowId(String value,Source source) {
    /** 입력 위치와 자체 발급, 기존 실행에서 이어받은 값을 구별한다. */
    public enum Source { SRC_HEADER, SRC_BODY, GENERATED, INHERITED }

    /** DB와 전달 규격을 벗어난 값은 잘라 쓰지 않는다. */
    public FlowId {
        Objects.requireNonNull(source);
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
        if (received!=null && (received.source==Source.SRC_HEADER || received.source==Source.SRC_BODY)) return received;
        return new FlowId(issued,Source.GENERATED);
    }

    /** 연계 실행이나 재처리의 새 거래에 원거래의 값을 전달한다. */
    public FlowId inherited() { return new FlowId(value,Source.INHERITED); }

    @Override public String toString() { return source.name(); }
}
