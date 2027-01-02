package io.utililabs.jag.policy.validation;

import com.google.re2j.Pattern;
import com.google.re2j.PatternSyntaxException;
import dev.cel.bundle.CelBuilder;
import dev.cel.bundle.CelFactory;
import dev.cel.common.CelAbstractSyntaxTree;
import dev.cel.common.CelOptions;
import dev.cel.common.CelSource;
import dev.cel.common.CelValidationException;
import dev.cel.common.ast.CelConstant;
import dev.cel.common.ast.CelExpr;
import dev.cel.common.ast.CelExpr.ExprKind.Kind;
import dev.cel.common.types.CelType;
import dev.cel.common.types.SimpleType;
import dev.cel.runtime.CelEvaluationException;
import java.util.*;
import java.util.function.Function;

/** 승인된 구문만 CEL의 형식 검사기로 넘긴다. 등록 항목 ID는 식 텍스트에 삽입하지 않는다. */
final class ValidationCompiler {
    // 핵심 엔진 §2.6.1의 문서 비용·구문 보호 상한이다. 개별 정책은 이 범위 안에서 낮출 수 있다.
    private static final int MAX_COST=10_000;
    private static final int MAX_DEPTH=64;
    private static final int MAX_LENGTH=2_000;
    private static final int MAX_PATTERN=256;
    private static final Set<String> OPERATORS=Set.of("_&&_","_||_","!_","_==_","_!=_","_<_","_<=_","_>_","_>=_");
    private static final CelOptions OPTIONS=CelOptions.current()
            .maxExpressionCodePointSize(MAX_LENGTH).maxParseExpressionNodeCount(MAX_COST)
            .maxParseRecursionDepth(MAX_DEPTH).enableComprehension(false).build();
    // 100개 허용값을 이스케이프해 표현하는 생성식에만 별도 상한을 쓴다.
    private static final int GENERATED_LENGTH=32_768;
    private final CelBuilder builder;
    private final boolean generated;
    private final Map<String,Function<ValidationValues,Object>> bindings=new HashMap<>();
    private final Set<String> items=new HashSet<>();
    private final Set<String> allowed;
    private final int budget;
    private int cost;
    private CelSource source;

    ValidationCompiler(Set<String> allowed,int budget) {
        this(allowed,budget,false);
    }

    ValidationCompiler(Set<String> allowed,int budget,boolean generated) {
        this.generated=generated;
        var options=generated?OPTIONS.toBuilder().maxExpressionCodePointSize(GENERATED_LENGTH).build():OPTIONS;
        this.builder=CelFactory.plannerCelBuilder().setOptions(options)
                .setStandardMacros(java.util.List.of()).setResultType(SimpleType.BOOL);
        if (budget<1 || budget>MAX_COST) throw new IllegalArgumentException("검증 비용 한도는 1~10,000입니다.");
        this.allowed=Set.copyOf(allowed);
        this.budget=budget;
    }

    ValidationExpression compile(String expression) {
        if (expression==null || expression.isBlank() || expression.codePointCount(0,expression.length())>(generated?GENERATED_LENGTH:MAX_LENGTH))
            throw new IllegalArgumentException("고급 식은 1~2,000자로 입력하세요.");
        try {
            var parsed=builder.build().parse(expression).getAst();
            source=parsed.getSource();
            var limited=CelAbstractSyntaxTree.newParsedAst(visit(parsed.getExpr(),1),source);
            var cel=builder.build();
            var checked=cel.check(limited).getAst();
            return new ValidationExpression(cel.createProgram(checked),bindings,items,cost);
        } catch (CelValidationException invalid) {
            if (invalid.getErrors().isEmpty()) throw new IllegalArgumentException("검증식의 구문을 확인하세요.");
            var at=invalid.getErrors().getFirst().getSourceLocation();
            throw new IllegalArgumentException(at.getLine()+"행 "+(at.getColumn()+1)+"열의 검증식 문법이나 타입을 확인하세요.");
        } catch (CelEvaluationException invalid) {
            throw new IllegalArgumentException("검증식을 실행 계획으로 만들 수 없습니다.");
        }
    }

    private CelExpr visit(CelExpr expr,int depth) {
        if (depth>MAX_DEPTH) throw error(expr,"식의 중첩을 줄이세요.");
        charge(expr,1);
        return switch (expr.getKind()) {
            case CONSTANT -> switch (expr.constant().getKind()) {
                case STRING_VALUE,INT64_VALUE,BOOLEAN_VALUE,DOUBLE_VALUE -> expr;
                default -> throw error(expr,"문자열·숫자·참거짓만 입력하세요.");
            };
            case SELECT -> field(expr);
            case CALL -> call(expr,depth);
            default -> throw error(expr,"등록한 추출 항목만 사용할 수 있습니다.");
        };
    }

    private CelExpr call(CelExpr expr,int depth) {
        var call=expr.call();
        var args=call.args();
        var target=call.target();
        if ("_[_]".equals(call.function())) return field(expr);
        if ("byteLen".equals(call.function()) && target.filter(t->named(t,"jag")).isPresent() && args.size()==1) {
            charge(expr,2);
            var item=item(args.getFirst());
            return bind(expr,SimpleType.INT,values->{
                int length=values.byteLength(item);
                if (length<0) throw new IllegalArgumentException("추출 바이트 길이를 확인하세요.");
                return (long)length;
            });
        }
        if (generated && target.filter(t->named(t,"jag")).isPresent() && !args.isEmpty()) {
            charge(expr,1+args.size());
            var key=item(args.getFirst());
            var literals=args.stream().skip(1).map(this::literal).toList();
            var predicate=StructuredValidation.operation(call.function(),literals);
            return bind(expr,SimpleType.BOOL,values->predicate.test(text(values,key)));
        }
        if ("matches".equals(call.function()) && args.size()==(target.isPresent()?1:2)) {
            var key=item(target.orElse(args.getFirst()));
            var regex=literal(args.getLast());
            int length=regex.codePointCount(0,regex.length());
            if (length==0 || length>MAX_PATTERN) throw error(expr,"정규식은 1~256자로 입력하세요.");
            charge(expr,2+length);
            // 동적 패턴과 거래 중 정규식 컴파일을 모두 막는다.
            try {
                var pattern=Pattern.compile(regex);
                return bind(expr,SimpleType.BOOL,values->pattern.matcher(text(values,key)).find());
            } catch (PatternSyntaxException invalid) {
                throw error(expr,"RE2 정규식을 확인하세요.");
            }
        }
        if (!("size".equals(call.function()) || "startsWith".equals(call.function())
                || target.isEmpty() && OPERATORS.contains(call.function())))
            throw error(expr,"허용되지 않은 함수 또는 연산입니다.");
        var rewritten=call.toBuilder().clearArgs();
        target.ifPresent(t->rewritten.setTarget(visit(t,depth+1)));
        for (var arg:args) rewritten.addArgs(visit(arg,depth+1));
        return expr.toBuilder().setCall(rewritten.build()).build();
    }

    private CelExpr field(CelExpr expr) {
        var key=item(expr);
        if (expr.getKind()==Kind.SELECT && expr.select().testOnly()) throw error(expr,"존재 검사는 필수 조건을 사용하세요.");
        return bind(expr,SimpleType.STRING,values->text(values,key));
    }

    private String item(CelExpr expr) {
        String key;
        if (expr.getKind()==Kind.SELECT && named(expr.select().operand(),"v")) {
            charge(expr,1);
            key=expr.select().field();
        } else if (expr.getKind()==Kind.CALL && "_[_]".equals(expr.call().function())
                && expr.call().args().size()==2 && named(expr.call().args().getFirst(),"v")) {
            charge(expr,2);
            key=literal(expr.call().args().getLast());
        } else throw error(expr,"v.항목ID 또는 v[\"항목ID\"]로 지정하세요.");
        if (!allowed.contains(key)) throw error(expr,"선택할 수 없는 추출 항목입니다.");
        items.add(key);
        return key;
    }

    private String literal(CelExpr expr) {
        if (expr.getKind()!=Kind.CONSTANT || expr.constant().getKind()!=CelConstant.Kind.STRING_VALUE)
            throw error(expr,"고정 문자열을 입력하세요.");
        return expr.constant().stringValue();
    }

    private CelExpr bind(CelExpr expr,CelType type,Function<ValidationValues,Object> reader) {
        var name="input_"+bindings.size();
        builder.addVar(name,type);
        bindings.put(name,reader);
        return CelExpr.ofIdent(expr.id(),name);
    }

    private static @org.jspecify.annotations.NonNull String text(ValidationValues values,String key) {
        var value=values.text(key);
        return value==null?"":value;
    }

    private static boolean named(CelExpr expr,String name) {
        return expr.getKind()==Kind.IDENT && name.equals(expr.ident().name());
    }

    private void charge(CelExpr expr,int amount) {
        cost+=amount;
        if (cost>budget) throw error(expr,"설정한 검증 비용 한도를 초과했습니다.");
    }

    private IllegalArgumentException error(CelExpr expr,String reason) {
        var at=source.getPositionsMap().get(expr.id());
        int offset=at==null?0:at;
        return new IllegalArgumentException((offset+1)+"번째 문자 · "+reason);
    }
}
