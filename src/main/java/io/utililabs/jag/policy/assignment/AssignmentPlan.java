package io.utililabs.jag.policy.assignment;

import io.utililabs.jag.policy.AssignmentDocument;
import io.utililabs.jag.policy.AssignmentDocument.*;
import io.utililabs.jag.policy.PolicyInputs;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.ValueItemDocument.ValueType;
import io.utililabs.jag.policy.validation.ValidationExpression;
import java.util.*;
import java.util.function.Supplier;
import tools.jackson.databind.JsonNode;

/** 승인 때 대상 경로와 조건을 확정한다. 실행 중에는 원본 입력에서만 읽고 모든 규칙 성공 후 전달한다. */
public final class AssignmentPlan {
    /** 거래 최초 접수 시 확정한 식별자다. */
    public record Identifiers(String tid,String gid,String uid) {
        @Override public String toString() { return "거래 식별자"; }
    }

    /** 호출자가 전달을 마친 뒤 변경된 본문을 지운다. 원본과 같은 배열이면 추가 소유권이 없다. */
    public record Result(Map<String,List<String>> headers,byte[] body) {
        @Override public String toString() { return "전달 결과"; }
    }

    private record Step(Rule rule,List<String> path,ValueType type,ValidationExpression condition) {}
    private final Base base;
    private final List<Step> steps;
    private final boolean body;

    /** 등록 항목의 값 형식과 조건 계산량을 실제 송신 전에 검사한다. */
    public AssignmentPlan(AssignmentDocument document,Map<String,ValueItemDocument> items) {
        var compiled=new ArrayList<Step>();
        int remaining=ValidationExpression.MAX_COST;
        boolean json=false;
        for (var rule:document.rules()) {
            if (rule.source()==Source.FIXED) throw new IllegalArgumentException("고정값 보호 정책을 확인하세요.");
            var condition=rule.when()==null?null:ValidationExpression.condition(rule.when());
            remaining-=1+(condition==null?0:condition.cost());
            if (remaining<0) throw new IllegalArgumentException("값 설정 규칙의 계산량을 줄이세요.");
            var path=rule.target()==Target.JSON_BODY?AssignmentDocument.path(rule.selector()):List.<String>of();
            json|=!path.isEmpty();
            var type=rule.item()==null?ValueType.STRING:items.get(rule.item()).valueType();
            compiled.add(new Step(rule,path,type,condition));
        }
        base=document.base();
        steps=List.copyOf(compiled);
        body=json;
    }

    /** 목적지가 JSON인 정책은 파일·스트리밍 경로에 연결할 수 없다. */
    public boolean writesBody() { return body; }

    /** 조건에 맞는 규칙만 순서대로 처리한다. 결과에는 전송 한도를 넘는 데이터를 포함하지 않는다. */
    public Result apply(Map<String,List<String>> headers,byte[] bytes,PolicyInputs.Extracted input,Identifiers ids,
                        Supplier<JsonNode> root,long headerLimit,int bodyLimit) {
        if (input.invalidItem()!=null) throw new IllegalArgumentException("값 설정 원본 항목을 확인하세요.");
        var output=new AssignedHeaders(headers,base,headerLimit);
        AssignedJson json=null;
        for (var step:steps) {
            if (step.condition()!=null && !step.condition().matches(input)) continue;
            var rule=step.rule();
            String value=switch (rule.source()) {
                case ITEM -> input.text(rule.item());
                case TRACE_ID -> ids.tid();
                case GID -> ids.gid();
                case UID -> ids.uid();
                case NONE -> null;
                case FIXED -> throw new IllegalArgumentException("고정값 보호 정책을 확인하세요.");
            };
            if (step.path().isEmpty()) output.apply(rule,value);
            else {
                if (json==null) json=new AssignedJson(root.get(),headers);
                json.apply(rule,step.path(),value,step.type());
            }
        }
        return new Result(output.result(),json==null?bytes:json.result(bytes,bodyLimit));
    }
}
