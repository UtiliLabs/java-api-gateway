package io.utililabs.jag.policy.validation;

import io.utililabs.jag.policy.ValidationDocument;
import io.utililabs.jag.policy.ValidationDocument.Advanced;
import io.utililabs.jag.policy.ValidationDocument.Rule;
import java.util.*;

/** 프로토콜과 무관한 명령별 검증 계획이다. 전체 규칙과 지정 규칙을 등록 순서로 병합해 첫 실패에서 멈춘다. */
public final class ValidationPlan {
    /** 거래 기록에는 원문과 식을 넣지 않는다. */
    public record Failure(int position,String code,String message) {}
    /** 화면에서 확인할 식과 승인 전 계산한 최악 경로 비용이다. */
    public record Preview(int position,String when,String expression,int cost) {}
    private record Step(String item,boolean optional,Preview preview,ValidationExpression guard,ValidationExpression condition,Failure failure) {}
    private final String commandItem;
    private final List<Step> common;
    private final Map<String,List<Step>> commands;
    private final List<Preview> previews;

    private ValidationPlan(String commandItem,List<Step> common,Map<String,List<Step>> commands,List<Preview> previews) {
        this.commandItem=commandItem;
        this.common=List.copyOf(common);
        commands.replaceAll((_,steps)->List.copyOf(steps));
        this.commands=Map.copyOf(commands);
        this.previews=List.copyOf(previews);
    }

    /** 추출 정의를 확인한 관리·적용 경계에서 한 번만 컴파일한다. 문서 한도는 명령별로 반복 배정하지 않는다. */
    public static ValidationPlan compile(ValidationDocument document) {
        var common=new ArrayList<Step>();
        var commands=new HashMap<String,List<Step>>();
        var previews=new ArrayList<Preview>();
        int remaining=document.costLimit();
        for (var rule:document.rules()) {
            int position=previews.size()+1;
            Step step;
            try {
                step=compile(rule,position,remaining);
            } catch (IllegalArgumentException invalid) {
                throw new IllegalArgumentException(position+"번째 검증 조건 · "+invalid.getMessage(),invalid);
            }
            previews.add(step.preview());
            remaining-=step.preview().cost();
            if (rule.commands().isEmpty()) common.add(step);
            for (var command:rule.commands()) commands.computeIfAbsent(command,_ ->new ArrayList<>()).add(step);
        }
        return new ValidationPlan(document.commandItem(),common,commands,previews);
    }

    private static Step compile(Rule rule,int position,int budget) {
        var items=rule.references();
        String when=null;
        ValidationExpression guard=null;
        if (rule.when()!=null) {
            when=StructuredValidation.term(rule.when());
            guard=new ValidationCompiler(items,budget,true).compile(when);
            budget-=guard.cost();
        }
        String expression=StructuredValidation.expression(rule);
        boolean generated=!(rule.condition() instanceof Advanced);
        var condition=new ValidationCompiler(items,budget,generated).compile(expression);
        if (rule.condition() instanceof Advanced advanced && !condition.items().equals(Set.copyOf(advanced.references())))
            throw new IllegalArgumentException("고급 식의 참조 항목과 등록 목록이 다릅니다.");
        var preview=new Preview(position,when,expression,condition.cost()+(guard==null?0:guard.cost()));
        return new Step(rule.item(),!(rule.condition() instanceof ValidationDocument.Required),preview,guard,condition,new Failure(position,rule.errorCode(),rule.message()));
    }

    /** 컴파일된 순서와 일치하는 읽기 전용 정보다. */
    public List<Preview> previews() { return previews; }

    /** 적용할 명령이 없으면 공통 규칙만 평가한다. 유효하면 null, 검증 실패면 첫 오류를 반환한다. */
    public Failure firstFailure(ValidationValues values) {
        return evaluate(values,null);
    }

    /** 샘플에서만 전체 순서를 남긴다. 실제 거래에서는 결과 배열을 할당하지 않는다. */
    public record Trial(List<String> states,Failure failure) {}

    /** 미대상과 첫 실패 이후 미실행을 구분한다. */
    public Trial inspect(ValidationValues values) {
        var states=new ArrayList<>(Collections.nCopies(previews.size(),"해당 없음"));
        var failure=evaluate(values,states);
        if (failure!=null) Collections.fill(states.subList(failure.position(),states.size()),"미실행");
        return new Trial(List.copyOf(states),failure);
    }

    private Failure evaluate(ValidationValues values,List<String> states) {
        var command=commandItem==null?null:values.text(commandItem);
        var specific=command==null?List.<Step>of():commands.getOrDefault(command,List.of());
        int i=0;
        int j=0;
        while (i<common.size() || j<specific.size()) {
            var step=j==specific.size() || i<common.size() &&
                    common.get(i).preview().position()<specific.get(j).preview().position()?common.get(i++):specific.get(j++);
            if (step.guard()!=null && !step.guard().matches(values)) continue;
            // 선택 항목의 값이 없으면 고급 식도 실행하지 않는다. 해석 오류는 추출 단계에서 별도로 차단한다.
            boolean passed=step.optional() && values.text(step.item())==null || step.condition().matches(values);
            if (states!=null) states.set(step.preview().position()-1,passed?"통과":"실패");
            if (!passed) return step.failure();
        }
        return null;
    }
}
