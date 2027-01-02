package io.utililabs.jag.policy.validation;

import dev.cel.runtime.CelEvaluationException;
import dev.cel.runtime.CelVariableResolver;
import dev.cel.runtime.Program;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

/** 승인 전에 형식·항목·비용을 확인한 불변 프로그램이다. 평가 입력은 요청 스레드에만 남는다. */
public final class ValidationExpression {
    /** 단일 승인 문서가 소비할 수 있는 정적 연산량의 구조 상한이다. */
    public static final int MAX_COST=ValidationCompiler.MAX_COST;
    private final Program program;
    private final Map<String,Function<ValidationValues,Object>> bindings;
    private final Set<String> items;
    private final int cost;

    ValidationExpression(Program program,Map<String,Function<ValidationValues,Object>> bindings,Set<String> items,int cost) {
        this.program=program;
        this.bindings=Map.copyOf(bindings);
        this.items=Set.copyOf(items);
        this.cost=cost;
    }

    /** 고급 식에서 허용한 등록 항목만 참조하며 식 내부의 목록 순회와 동적 함수는 거부한다. */
    public static ValidationExpression compile(String expression,Set<String> allowed,int budget) {
        return new ValidationCompiler(allowed,budget).compile(expression);
    }

    /** 값 설정의 적용 여부도 같은 비교 연산과 비용 검사를 사용한다. */
    public static ValidationExpression condition(io.utililabs.jag.policy.ValidationDocument.Term term) {
        return new ValidationCompiler(Set.of(term.item()),ValidationCompiler.MAX_COST,true)
                .compile(StructuredValidation.term(term));
    }

    /** 사용처·권한·추출 계획에서 공통으로 쓰는 실제 참조 항목이다. */
    public Set<String> items() { return items; }

    /** 단락 평가와 무관하게 전체 경로를 기준으로 산정한 비용이다. */
    public int cost() { return cost; }

    /** 평가 중 타입·입력 오류가 나면 검증 성공으로 간주하지 않는다. 식이나 원문을 예외에 포함하지 않는다. */
    public boolean matches(ValidationValues values) {
        CelVariableResolver resolver=name->{
            var reader=bindings.get(name);
            return reader==null?Optional.empty():Optional.of(reader.apply(values));
        };
        try {
            return Boolean.TRUE.equals(program.eval(resolver));
        } catch (CelEvaluationException | IllegalArgumentException invalid) {
            throw new IllegalArgumentException("검증식 입력값과 문자셋을 확인하세요.");
        }
    }
}
