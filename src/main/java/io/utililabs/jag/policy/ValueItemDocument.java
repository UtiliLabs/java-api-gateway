package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import java.util.List;
import java.util.Set;
import org.jspecify.annotations.NonNull;

/** 수신 원문에서 읽는 단일 업무 항목이다. 방향과 용도가 일치하는 등록 항목만 참조할 수 있다. */
public record ValueItemDocument(String name,boolean enabled,String direction,Set<String> purposes,
                                boolean secret,int maxLength,List<Selector> selectors) implements ConfigurationDocument {
    /** 값 추출 관리의 설정 버전이다. */
    public static final ConfigurationType<@NonNull ValueItemDocument> TYPE=
            new ConfigurationType<>(ConfigurationKind.VALUE_ITEM,"value-extraction",ValueItemDocument.class,1,false,true);

    /** 고정길이 위치는 0부터 센 바이트 단위다. JSON 경로는 JSON Pointer이다. */
    public record Selector(Format format,String location,String charset,int offset,int length) {}

    /** 형식마다 허용된 해석기만 사용한다. */
    public enum Format { HEADER, JSON, FIXED }

    /** 원본 형식에 맞는 후보를 등록 순서대로 시도한다. */
    public ValueItemDocument {
        purposes=Set.copyOf(purposes);
        selectors=List.copyOf(selectors);
        if (name==null || name.isBlank() || direction==null || selectors.isEmpty() || maxLength<1)
            throw new IllegalArgumentException("추출 항목의 이름·방향·길이·위치를 확인하세요.");
        for (var selector:selectors) RequestValueReader.check(selector);
    }

    /** 비밀값은 원문 저장 선택과 무관하게 차단한다. */
    @Override public boolean selectable(ConfigurationKind source,ConfigurationLink link) {
        return source==ConfigurationKind.ADAPTER && "LOG_FIELD".equals(link.relation())
                && enabled && !secret && "REQUEST".equals(direction)
                && purposes.contains(("GID".equals(link.detail()) || "EID".equals(link.detail()))?"TRACE_ID":"LOG");
    }
}
