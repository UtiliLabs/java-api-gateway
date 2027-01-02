package io.utililabs.jag.policy;

import io.utililabs.jag.policy.validation.ValidationValues;
import java.nio.CharBuffer;
import java.nio.charset.*;
import java.util.*;

/** 설정 적용 때 추출 위치를 컴파일한다. 거래별 결과와 문자셋은 해당 호출에서만 보유한다. */
public final class PolicyInputs {
    private record Location(ValueItemDocument.Selector selector,RequestValueReader.Reader reader,Charset charset) {}
    private record Field(String id,ValueItemDocument item,List<Location> locations) {}
    private record Value(String text,Charset charset) {}
    /** 시험 결과에서만 사용하는 보호 처리된 항목이다. */
    public record Observation(String item,String state,String value) {}

    /** 해석 오류와 선택 항목 누락을 구별한다. 오류가 있으면 규칙 검사를 시작하지 않는다. */
    public static final class Extracted implements ValidationValues {
        private final Map<String,Value> values=new HashMap<>();
        private String invalidItem;

        private Extracted() {}

        /** 해석할 수 없거나 필수 항목을 찾지 못한 첫 항목 ID다. */
        public String invalidItem() { return invalidItem; }

        @Override public String text(String item) {
            var value=values.get(item);
            return value==null?null:value.text();
        }

        @Override public int byteLength(String item) {
            var value=values.get(item);
            if (value==null) return 0;
            try {
                return value.charset().newEncoder().encode(CharBuffer.wrap(value.text())).remaining();
            } catch (CharacterCodingException invalid) {
                return -1;
            }
        }
    }

    private final List<Field> fields;
    private final boolean body;

    /** 같은 XML 문서의 모든 위치를 한 번에 읽을 수 있도록 경로를 모은다. */
    public PolicyInputs(io.utililabs.jag.configuration.ConfigurationDocument document,Map<String,ValueItemDocument> items) {
        var xml=new XmlValuePlan();
        var compiled=new ArrayList<Field>();
        boolean requiredBody=false;
        for (var link:document.links()) {
            var item=items.get(link.code());
            if (item==null || !item.direction().equals(link.detail()) || !item.purposes().contains(link.relation())
                    || document.enabled() && !item.enabled())
                throw new IllegalArgumentException("값 추출 항목의 사용 여부·방향·허용 용도를 확인하세요.");
            var positions=new ArrayList<Location>();
            for (var selector:item.selectors()) {
                requiredBody|=selector.format()!=ValueItemDocument.Format.HEADER && selector.format()!=ValueItemDocument.Format.IDENTITY;
                var charset=selector.charset()==null || selector.charset().isEmpty()
                        ?StandardCharsets.UTF_8:RequestValueReader.charset(selector.charset());
                positions.add(new Location(selector,RequestValueReader.compile(selector,xml),charset));
            }
            compiled.add(new Field(link.code(),item,List.copyOf(positions)));
        }
        fields=List.copyOf(compiled);
        body=requiredBody;
    }

    void registerXml(XmlValuePlan plan) {
        for (var field:fields) for (var location:field.locations())
            if (location.selector().format()==ValueItemDocument.Format.XML) plan.register(location.selector());
    }

    /** 메타데이터만 사용하는 경우 본문을 미리 읽지 않는다. */
    public boolean needsBody() { return body; }

    /** 원문을 복사하거나 저장하지 않는다. 인증 항목은 검증된 주체에서만 가져온다. */
    public Extracted extract(Map<String,List<String>> headers,byte[] bytes,String client,Map<String,String> claims) {
        return extract(new RequestValueReader(headers,bytes,client,claims),null);
    }

    Extracted extract(RequestValueReader input,List<Observation> observations) {
        var result=new Extracted();
        for (var field:fields) {
            String state="누락";
            String text=null;
            boolean invalid=false;
            for (var location:field.locations()) {
                text=input.select(location.reader(),field.item());
                if (text!=null) {
                    result.values.put(field.id(),new Value(text,location.charset()));
                    state="일치";
                    break;
                }
                var issue=input.issue();
                boolean stop=input.stop(location.selector());
                // 중복·형식 오류는 다음 위치에서도 값을 찾지 못하면 선택 항목이라도 성공으로 처리하지 않는다.
                if (!invalid) state=issue.label;
                invalid|=stop || issue!=RequestValueReader.Issue.ABSENT && issue!=RequestValueReader.Issue.EMPTY
                        && issue!=RequestValueReader.Issue.NULL;
                if (stop) break;
            }
            if (text==null && result.invalidItem==null &&
                    (invalid || field.item().required()==ValueItemDocument.Requirement.REQUIRED)) result.invalidItem=field.id();
            if (observations!=null) observations.add(new Observation(field.id(),state,
                    text==null?null:ValueSample.preview(text,field.item().secret())));
        }
        return result;
    }
}
