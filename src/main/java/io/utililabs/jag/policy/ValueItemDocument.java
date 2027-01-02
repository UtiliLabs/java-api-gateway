package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import java.util.List;
import java.util.Set;
import org.jspecify.annotations.NonNull;

/** 수신 원문에서 읽는 단일 업무 항목이다. 방향과 용도가 일치하는 등록 항목만 참조할 수 있다. */
public record ValueItemDocument(String name,boolean enabled,String direction,Set<String> purposes,
                                boolean secret,int maxLength,List<Selector> selectors,
                                ValueType valueType,String description,Requirement required,
                                OverrideRule override) implements ConfigurationDocument {
    /** 이전 등록본의 미지정 정책은 선택·상속으로 읽는다. */
    public ValueItemDocument(String name,boolean enabled,String direction,Set<String> purposes,
                             boolean secret,int maxLength,List<Selector> selectors,ValueType valueType,String description) {
        this(name,enabled,direction,purposes,secret,maxLength,selectors,valueType,description,null,null);
    }

    /** 필수 여부는 업무 검증 사용처에서만 강제한다. 로그 추출 실패는 송신을 막지 않는다. */
    public enum Requirement { OPTIONAL, REQUIRED }
    /** 명시 허용된 항목만 거래에서 위치를 바꿀 수 있다. */
    public enum OverrideRule { INHERIT, ALLOW }
    /** 누락 시 현재 항목의 다음 위치를 읽을지 판정을 중단할지 정한다. */
    public enum Missing { NEXT, ERROR }
    /** 승인된 별도 선택 정책이 없는 다중값을 임의로 하나만 쓰지 않는다. */
    public enum Multiple { ERROR }

    /** 값 추출 관리의 설정 버전이다. */
    public static final ConfigurationType<@NonNull ValueItemDocument> TYPE=
            new ConfigurationType<>(ConfigurationKind.VALUE_ITEM,"value-extraction",ValueItemDocument.class,3,true,true);

    /** 고정길이의 시작 위치는 0부터 세며 문자 단위는 유니코드 코드 포인트 기준이다. */
    public enum Unit { BYTE, CHAR }

    /** 기존 위치의 단위가 없으면 바이트 위치를 보존한다. */
    public record Selector(Format format,String location,String charset,int offset,int length,Unit unit,String namespace,
                           Delimited delimited,Missing missing,Multiple multiple) {
        /** 정책 필드 도입 전의 위치는 누락 시 다음 위치, 중복 시 오류를 적용한다. */
        public Selector(Format format,String location,String charset,int offset,int length,Unit unit,String namespace,Delimited delimited) {
            this(format,location,charset,offset,length,unit,namespace,delimited,null,null);
        }
        /** 기존 형식에는 구분자 정보가 없다. */
        public Selector(Format format,String location,String charset,int offset,int length,Unit unit,String namespace) {
            this(format,location,charset,offset,length,unit,namespace,null);
        }
        /** XML 이외의 형식은 이름 공간을 지정하지 않는다. */
        public Selector(Format format,String location,String charset,int offset,int length,Unit unit) {
            this(format,location,charset,offset,length,unit,null);
        }
        /** 바이트 기반 등록본과 단위가 필요 없는 위치의 생성 경로다. */
        public Selector(Format format,String location,String charset,int offset,int length) {
            this(format,location,charset,offset,length,null);
        }

        /** 단위가 없는 구형 고정길이와 불필요한 단위가 섞인 입력을 구분한다. */
        public Selector {
            if (missing==null) missing=Missing.NEXT;
            if (multiple==null) multiple=Multiple.ERROR;
            if ((format==Format.DELIMITED)!=(delimited!=null)) throw new IllegalArgumentException("구분자 설정을 확인하세요.");
            if (namespace!=null && namespace.isBlank()) namespace=null;
            if (namespace!=null && format!=Format.XML) throw new IllegalArgumentException("XML에서만 이름 공간을 지정하세요.");
            if (format==Format.FIXED && unit==null) unit=Unit.BYTE;
            if (format!=Format.FIXED && unit!=null)
                throw new IllegalArgumentException("길이 단위는 고정길이에서만 지정하세요.");
        }
    }

    /** 구분자 출처의 필드 번호는 화면·엑셀 모두 1부터 센다. */
    public record Delimited(String delimiter,int index,String escape,String quote) {
        /** 선택 기호가 비었으면 파서 옵션을 끈다. */
        public Delimited {
            if ("".equals(escape)) escape=null;
            if ("".equals(quote)) quote=null;
            var symbols=new java.util.HashSet<String>();
            if (delimiter==null || index<1 || index>RequestTracePlan.MAX_BODY_BYTES+1)
                throw new IllegalArgumentException("구분자와 필드 순번을 확인하세요.");
            for (var symbol:new String[]{delimiter,quote,escape}) {
                if (symbol!=null && (symbol.length()!=1 || symbol.isBlank() || Character.isSurrogate(symbol.charAt(0))
                        || Character.isISOControl(symbol.charAt(0)) || !symbols.add(symbol)))
                    throw new IllegalArgumentException("구분자와 선택 기호는 서로 다른 한 글자여야 합니다.");
            }
        }
    }

    /** 형식마다 허용된 해석기만 사용한다. */
    public enum Format { HEADER, JSON, XML, FIXED, DELIMITED, TEXT, IDENTITY }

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
        if (required==null) required=Requirement.OPTIONAL;
        if (override==null) override=OverrideRule.INHERIT;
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
                case XML, DELIMITED, TEXT, IDENTITY -> new Selector(selector.format(),selector.location(),selector.charset(),
                        0,0,null,selector.namespace(),selector.delimited());
                case FIXED -> new Selector(Format.FIXED,null,selector.charset(),selector.offset(),selector.length(),selector.unit());
            };
            if (!locations.add(key)) throw new IllegalArgumentException("같은 추출 위치가 중복되었습니다.");
        }
    }

    /** 환경 공통 GID 후보와 SRC 후보 선택에 사용하는 활성 요청 항목이다. */
    public boolean gidCandidate() {
        return enabled && !secret && "REQUEST".equals(direction) && purposes.contains("TRACE_ID");
    }

    /** 비밀값은 원문 저장 선택과 무관하게 차단한다. */
    @Override public boolean selectable(ConfigurationKind source,ConfigurationLink link) {
        return source==ConfigurationKind.ADAPTER && "LOG_FIELD".equals(link.relation())
                && enabled && !secret && "REQUEST".equals(direction)
                && purposes.contains(("GID".equals(link.detail()) || "EID".equals(link.detail()))?"TRACE_ID":"LOG");
    }
}
