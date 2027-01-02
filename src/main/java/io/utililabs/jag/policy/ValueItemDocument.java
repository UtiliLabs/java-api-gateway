package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import java.util.List;
import java.util.Set;
import org.jspecify.annotations.NonNull;

/** 수신 원문에서 읽는 단일 업무 항목이다. 방향과 용도가 일치하는 등록 항목만 참조할 수 있다. */
public record ValueItemDocument(String name,boolean enabled,String direction,Set<String> purposes,
                                boolean secret,int maxLength,List<Selector> selectors,
                                ValueType valueType,String description) implements ConfigurationDocument {
    /** 값 추출 관리의 설정 버전이다. */
    public static final ConfigurationType<@NonNull ValueItemDocument> TYPE=
            new ConfigurationType<>(ConfigurationKind.VALUE_ITEM,"value-extraction",ValueItemDocument.class,2,true,true);

    /** 고정길이의 시작 위치는 0부터 세며 문자 단위는 유니코드 코드 포인트 기준이다. */
    public enum Unit { BYTE, CHAR }

    /** 기존 위치의 단위가 없으면 바이트 위치를 보존한다. */
    public record Selector(Format format,String location,String charset,int offset,int length,Unit unit) {
        /** 바이트 기반 등록본과 단위가 필요 없는 위치의 생성 경로다. */
        public Selector(Format format,String location,String charset,int offset,int length) {
            this(format,location,charset,offset,length,null);
        }

        /** 단위가 없는 구형 고정길이와 불필요한 단위가 섞인 입력을 구분한다. */
        public Selector {
            if (format==Format.FIXED && unit==null) unit=Unit.BYTE;
            if (format!=Format.FIXED && unit!=null)
                throw new IllegalArgumentException("길이 단위는 고정길이에서만 지정하세요.");
        }
    }

    /** 형식마다 허용된 해석기만 사용한다. */
    public enum Format { HEADER, JSON, FIXED }

    /** 추적·로그 필드로 원본을 옮기기 전에 자료형을 확인한다. 숫자를 다시 포맷하지 않는다. */
    public enum ValueType {
        STRING, NUMBER, BOOLEAN;

        private static final java.util.regex.Pattern NUMBER_TEXT=java.util.regex.Pattern.compile(
                "-?[0-9]++(?:[.][0-9]++)?(?:[eE][+-]?[0-9]++)?");

        /** 문자열은 그대로 보존하고 숫자와 논리값은 전체가 올바른 표기일 때만 허용한다. */
        public boolean accepts(String value) {
            return switch (this) {
                case STRING -> true;
                case NUMBER -> NUMBER_TEXT.matcher(value).matches();
                case BOOLEAN -> "true".equals(value) || "false".equals(value);
            };
        }
    }

    /** 값 추출 방향의 보호 코드다. */
    public enum Direction { REQUEST, RESPONSE }
    /** 참조하는 기능별 보호 코드다. */
    public enum Purpose { VALIDATE, TRACE_ID, AUTHZ, ROUTE, LOG, INSERT }
    /** 원문 노출 제한을 결정하는 민감도다. */
    public enum Sensitivity { NORMAL, PROTECTED }

    /** 원본 형식에 맞는 후보를 등록 순서대로 시도한다. */
    public ValueItemDocument {
        // 기존 형식에는 타입이 없어 식별자 앞의 0을 보존하는 문자열로 해석한다.
        if (valueType==null) valueType=ValueType.STRING;
        if (description!=null && description.isBlank()) description=null;
        if (direction==null || purposes==null || selectors==null || purposes.stream().anyMatch(java.util.Objects::isNull)
                || selectors.stream().anyMatch(java.util.Objects::isNull))
            throw new IllegalArgumentException("방향·허용 용도·추출 위치를 확인하세요.");
        Direction.valueOf(direction);
        for (var purpose:purposes) Purpose.valueOf(purpose);
        purposes=java.util.Collections.unmodifiableSortedSet(new java.util.TreeSet<>(purposes));
        selectors=List.copyOf(selectors);
        if (name==null || name.isBlank() || !name.equals(name.strip()) || name.codePointCount(0,name.length())>80
                || name.codePoints().anyMatch(Character::isISOControl) || purposes.isEmpty()
                || selectors.isEmpty() || maxLength<1)
            throw new IllegalArgumentException("추출 항목의 이름·방향·길이·위치를 확인하세요.");
        var locations=new java.util.HashSet<Selector>();
        for (var selector:selectors) {
            RequestValueReader.check(selector);
            var key=switch (selector.format()) {
                case HEADER -> new Selector(Format.HEADER,selector.location().toLowerCase(java.util.Locale.ROOT),null,0,0);
                case JSON -> new Selector(Format.JSON,RequestValueReader.pointer(selector.location()),null,0,0);
                case FIXED -> new Selector(Format.FIXED,null,selector.charset(),selector.offset(),selector.length(),selector.unit());
            };
            if (!locations.add(key)) throw new IllegalArgumentException("같은 추출 위치가 중복되었습니다.");
        }
    }

    /** 비밀값은 원문 저장 선택과 무관하게 차단한다. */
    @Override public boolean selectable(ConfigurationKind source,ConfigurationLink link) {
        return source==ConfigurationKind.ADAPTER && "LOG_FIELD".equals(link.relation())
                && enabled && !secret && "REQUEST".equals(direction)
                && purposes.contains(("GID".equals(link.detail()) || "EID".equals(link.detail()))?"TRACE_ID":"LOG");
    }
}
