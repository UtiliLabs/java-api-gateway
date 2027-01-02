package io.utililabs.jag.policy;

import io.utililabs.jag.shared.SafeFailure;
import java.nio.CharBuffer;
import java.nio.charset.CharacterCodingException;
import java.util.*;

/** 편집 중인 가상 전문만 읽는다. 원문은 DB·감사·저널로 넘기지 않으며 인증된 주체를 만들지 않는다. */
public record ValueSample(String headers,String body,String charset) {
    /** 위치는 화면과 같은 1부터 센 순서다. 보호값은 성공하더라도 마스킹한다. */
    public record Candidate(int order,String state,String value,boolean selected) {}
    /** 설정 내용의 검증 지문을 결과와 묶는다. 지문 생성에는 가상 전문을 넣지 않는다. */
    public record Result(String digest,List<Candidate> candidates,boolean requiredMissing) {}

    /** 실제 계획의 해석기와 원본을 공유한다. 모든 위치를 관측하지만 첫 유효값만 선택한다. */
    public Result evaluate(ValueItemDocument document,String digest) {
        var fields=parseHeaders();
        var input=new RequestValueReader(fields,encode());
        var plan=new XmlValuePlan();
        var readers=document.selectors().stream().map(selector->RequestValueReader.compile(selector,plan)).toList();
        var rows=new ArrayList<Candidate>();
        boolean selected=false;
        boolean stopped=false;
        for (var selector:document.selectors()) {
            var value=input.select(readers.get(rows.size()),document);
            boolean valid=value!=null;
            String state=valid?"일치":input.issue().label;
            if (selector.format()==ValueItemDocument.Format.IDENTITY) state="인증된 요청에서만 확인";
            boolean choose=valid && !selected && !stopped;
            if (stopped) state+=" · 선택 제외";
            rows.add(new Candidate(rows.size()+1,state,valid?preview(value,document.secret()):null,choose));
            selected|=choose;
            stopped|=!selected && input.stop(selector);
        }
        return new Result(digest,List.copyOf(rows),!selected && document.required()==ValueItemDocument.Requirement.REQUIRED);
    }

    /** 운영본의 모든 활성 후보가 하나의 가상 입력과 XML 경로 계획을 공유한다. ID는 발급하지 않는다. */
    public Result evaluateGids(GidOrderDocument order,Map<String,ValueItemDocument> items,String digest) {
        var input=new RequestValueReader(parseHeaders(),encode());
        var xml=new XmlValuePlan();
        var plans=new HashMap<String,List<RequestValueReader.Reader>>();
        for (var entry:order.entries()) {
            var item=items.get(entry.item());
            if (item==null || !item.gidCandidate()) throw SafeFailure.forbidden();
            if (entry.enabled()) plans.put(entry.item(),item.selectors().stream()
                    .map(selector->RequestValueReader.compile(selector,xml)).toList());
        }
        var rows=new ArrayList<Candidate>();
        boolean selected=false;
        for (var entry:order.entries()) {
            var item=items.get(entry.item());
            var readers=plans.getOrDefault(entry.item(),List.of());
            String state=entry.enabled()?"누락":"미사용";
            String matched=null;
            for (int i=0;i<readers.size();i++) {
                var selector=item.selectors().get(i);
                var value=input.select(readers.get(i),item);
                if (value==null) {
                    if (selector.format()==ValueItemDocument.Format.IDENTITY) state="인증된 요청에서만 확인";
                    else if (input.issue()!=RequestValueReader.Issue.ABSENT) state=input.issue().label;
                    if (input.stop(selector)) break;
                } else if (io.utililabs.jag.transaction.FlowId.valid(value)) {
                    state="일치";
                    matched=value;
                    break;
                } else state="GID 형식 오류";
            }
            rows.add(new Candidate(rows.size()+1,state,matched,!selected && matched!=null));
            selected|=matched!=null;
        }
        return new Result(digest,List.copyOf(rows),false);
    }

    private static String preview(String value,boolean protectedValue) {
        if (protectedValue) return "****";
        // 긴 샘플의 응답 크기만 제한하고 선택 판정에는 원래 길이를 사용한다.
        return value.codePointCount(0,value.length())<=100?value:value.substring(0,value.offsetByCodePoints(0,100))+"…";
    }

    private Map<String,List<String>> parseHeaders() {
        var fields=new TreeMap<String,List<String>>(String.CASE_INSENSITIVE_ORDER);
        if (headers==null || headers.isEmpty()) return fields;
        if (headers.length()>RequestTracePlan.MAX_BODY_BYTES)
            throw SafeFailure.invalid("headers","샘플 헤더가 너무 큽니다.");
        headers.lines().filter(line->!line.isBlank()).forEach(line->{
            int colon=line.indexOf(':');
            String name=colon<1?"":line.substring(0,colon).strip();
            if (!name.matches("[A-Za-z0-9_-]{1,128}") || RequestValueReader.PROTECTED.contains(name.toLowerCase(Locale.ROOT)))
                throw SafeFailure.invalid("headers","보호 헤더를 제외하고 이름: 값 형식으로 입력하세요.");
            fields.computeIfAbsent(name,_->new ArrayList<>()).add(line.substring(colon+1).strip());
        });
        return fields;
    }

    private byte[] encode() {
        if (body==null || body.isEmpty()) return null;
        try {
            if (body.length()<=RequestTracePlan.MAX_BODY_BYTES) {
                var buffer=RequestValueReader.charset(charset).newEncoder().encode(CharBuffer.wrap(body));
                if (buffer.remaining()<=RequestTracePlan.MAX_BODY_BYTES) {
                    byte[] bytes=new byte[buffer.remaining()];
                    buffer.get(bytes);
                    return bytes;
                }
            }
        } catch (CharacterCodingException | IllegalArgumentException invalid) {
            throw SafeFailure.invalid("charset","샘플 문자셋과 본문 문자를 확인하세요.");
        }
        throw SafeFailure.invalid("body","샘플 본문이 추출 상한을 초과했습니다.");
    }
}
