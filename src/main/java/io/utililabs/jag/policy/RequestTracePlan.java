package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.transaction.FlowId;
import io.utililabs.jag.policy.assignment.AssignmentPlan;
import io.utililabs.jag.transaction.TraceInfo;
import java.util.*;

/** 승인된 수신 설정 하나에 연결된 불변 추출 계획이다. 거래 실행 중에는 DB를 읽거나 경로를 컴파일하지 않는다. */
public final class RequestTracePlan {
    /** 경로 해석기의 메모리 증폭을 제한하는 구조 한도다. 개별 수신·거래 상한이 더 작으면 그 값을 따른다. */
    public static final int MAX_BODY_BYTES=64*1024;

    private record Step(TraceBinding binding,ValueItemDocument item,ValueItemDocument.Selector selector,boolean metadataOnly,RequestValueReader.Reader reader) {}
    private final List<Step> steps;
    private final boolean body;
    private final XmlValuePlan sharedXml;

    private RequestTracePlan(List<Step> steps) {
        this(steps,null);
    }

    private RequestTracePlan(List<Step> steps,XmlValuePlan sharedXml) {
        this.sharedXml=sharedXml;
        this.steps=List.copyOf(steps);
        this.body=steps.stream().anyMatch(step->!step.metadataOnly());
    }

    /** 연결이 없으면 거래 본문이나 헤더를 추가로 읽지 않는다. */
    public static final RequestTracePlan EMPTY=new RequestTracePlan(List.of());

    /** 추출 항목이 사라지거나 사용 목적이 맞지 않으면 새 설정 세대의 적용을 차단한다. */
    public static RequestTracePlan compile(SnapshotDraft draft,List<TraceBinding> bindings) {
        if (bindings.isEmpty()) return EMPTY;
        var steps=new ArrayList<Step>();
        var xml=new XmlValuePlan();
        for (var binding:bindings) {
            if (binding.storage()==TraceBinding.Storage.OFF) continue;
            var item=draft.find(ValueItemDocument.TYPE,binding.item())
                    .orElseThrow(()->new IllegalArgumentException("등록된 추출 항목을 확인하세요.")).document();
            var link=new ConfigurationLink("LOG_FIELD","",ConfigurationKind.VALUE_ITEM,binding.item(),binding.field().name());
            if (!item.selectable(ConfigurationKind.ADAPTER,link))
                throw new IllegalArgumentException("활성 요청 항목의 허용 용도와 보호 설정을 확인하세요.");
            for (var selector:item.selectors()) {
                steps.add(new Step(binding,item,selector,selector.format()==ValueItemDocument.Format.HEADER
                        || selector.format()==ValueItemDocument.Format.IDENTITY,
                        RequestValueReader.compile(selector,xml)));
            }
        }
        return steps.isEmpty()?EMPTY:new RequestTracePlan(steps);
    }

    /** 추적과 업무 검증에서 같은 XML 문서를 두 번 해석하지 않도록 적용 시점에 경로를 병합한다. */
    public RequestTracePlan combined(ValidationPlans.Bound request) {
        return combined(request,null);
    }

    /** 1회 파싱에 필요한 요청 또는 응답의 전체 경로를 같은 세대에서 고정한다. */
    public RequestTracePlan combined(ValidationPlans.Bound request,AssignmentPlans.Bound assignment) {
        int consumers=(body?1:0)+(request!=null && request.inputs().needsBody()?1:0)
                +(assignment!=null && assignment.inputs().needsBody()?1:0);
        if (consumers<2) return this;
        var xml=new XmlValuePlan();
        for (var step:steps) if (step.selector().format()==ValueItemDocument.Format.XML) xml.register(step.selector());
        if (request!=null) request.inputs().registerXml(xml);
        if (assignment!=null) assignment.inputs().registerXml(xml);
        return new RequestTracePlan(steps,xml);
    }

    /** 본문 항목이 없으면 원본 스트림을 모으지 않는다. */
    public boolean needsBody() { return body; }

    /** 원문을 보유하지 않는 저널용 결과다. */
    public record Captured(FlowId gid,TraceInfo info) {}

    /** 입력 헤더는 대소문자를 구분하지 않는 전송 경계의 맵이다. 본문이 없는 경우 null을 허용한다. */
    public Captured capture(Map<String,List<String>> headers,byte[] bytes,FlowId fallback) {
        return capture(headers,bytes,fallback,null,Map.of());
    }

    /** 인증 정보는 인가 결과에서만 전달한다. 인증 전 또는 클레임이 없는 흐름에서는 빈 맵을 사용한다. */
    public Captured capture(Map<String,List<String>> headers,byte[] bytes,FlowId fallback,String client,Map<String,String> verified) {
        return capture(new RequestValueReader(headers,bytes,client,verified),fallback);
    }

    /** 검증 실패도 추적 ID가 유지되어야 하므로 저널용 결과를 함께 반환한다. */
    public record Checked(Captured captured,String error) {}

    /** 같은 거래의 헤더·디코딩·JSON·XML을 공유한다. */
    public Checked inspect(Map<String,List<String>> headers,byte[] bytes,FlowId fallback,String client,
                           Map<String,String> verified,ValidationPlans.Bound validation) {
        var input=new RequestValueReader(headers,bytes,client,verified);
        input.useXml(sharedXml);
        return new Checked(capture(input,fallback),validation==null?null:validation.failure(input));
    }

    /** 실패해도 원본에서 확정한 추적값은 유지한다. 변경 중인 일부 결과는 송신하지 않는다. */
    public record Delivery(Captured captured,String error,AssignmentPlan.Result result) {}

    /** 추출·검증이 끝난 뒤에만 결과를 만든다. 응답은 빈 추적 계획으로 최초 GID를 보존한다. */
    public Delivery prepare(Map<String,List<String>> headers,byte[] bytes,FlowId fallback,String client,
                            Map<String,String> verified,ValidationPlans.Bound validation,AssignmentPlans.Bound assignment,
                            String tid,java.util.UUID uid,long headerLimit,long bodyLimit) {
        var input=new RequestValueReader(headers,bytes,client,verified);
        input.useXml(sharedXml);
        var captured=capture(input,fallback);
        var error=validation==null?null:validation.failure(input);
        if (error!=null || assignment==null) return new Delivery(captured,error,null);
        try {
            var ids=new AssignmentPlan.Identifiers(tid,captured.gid().value(),uid.toString());
            return new Delivery(captured,null,assignment.apply(input,headers,bytes,ids,headerLimit,bodyLimit));
        } catch (IllegalArgumentException invalid) {
            return new Delivery(captured,"VALUE_ASSIGNMENT",null);
        }
    }

    private Captured capture(RequestValueReader input,FlowId fallback) {
        var fields=new EnumMap<TraceBinding.@org.jspecify.annotations.NonNull Field,String>(TraceBinding.Field.class);
        var gid=fallback;
        TraceBinding stopped=null;
        for (var step:steps) {
            if (step.binding()==stopped) continue;
            var field=Objects.requireNonNull(step.binding().field());
            if (fields.containsKey(field)) continue;
            var value=input.select(step.reader(),step.item());
            if (value==null) {
                // 한 항목의 위치 탐색만 끝낸다. 다른 GID 후보와 거래 처리는 계속한다.
                if (input.stop(step.selector())) stopped=step.binding();
                continue;
            }
            if (field==TraceBinding.Field.GID) {
                if (fallback.retained() || !FlowId.valid(value)) continue;
                gid=new FlowId(value);
            } else if (field==TraceBinding.Field.EID) {
                if (!FlowId.valid(value)) continue;
            } else if (step.binding().storage()==TraceBinding.Storage.MASKED) {
                value="****";
            }
            fields.put(field,value);
        }
        return new Captured(gid,info(fields));
    }

    private static TraceInfo info(Map<TraceBinding.@org.jspecify.annotations.NonNull Field,String> fields) {
        if (fields.isEmpty() || fields.size()==1 && fields.containsKey(TraceBinding.Field.GID)) return null;
        return new TraceInfo(fields.get(TraceBinding.Field.EID),fields.get(TraceBinding.Field.INFO1),fields.get(TraceBinding.Field.INFO2),
                fields.get(TraceBinding.Field.INFO3),fields.get(TraceBinding.Field.INFO4),fields.get(TraceBinding.Field.INFO5));
    }
}
