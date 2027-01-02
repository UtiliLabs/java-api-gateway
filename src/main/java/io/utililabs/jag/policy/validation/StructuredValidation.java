package io.utililabs.jag.policy.validation;

import io.utililabs.jag.policy.ValidationDocument.*;
import io.utililabs.jag.policy.ValueItemDocument.Unit;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import tools.jackson.databind.json.JsonMapper;

/** 구조화 입력만 CEL로 생성한다. 식별자와 문자열은 리터럴로 인코딩하고 고급 식은 합성하지 않는다. */
final class StructuredValidation {
    private static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("uuuuMMdd",Locale.ROOT)
            .withResolverStyle(ResolverStyle.STRICT);
    private static final DateTimeFormatter TIME=DateTimeFormatter.ofPattern("uuuuMMddHHmmss",Locale.ROOT)
            .withResolverStyle(ResolverStyle.STRICT);
    // 숫자 비교 문법은 프로그램이 소유한다. 운영자가 입력하는 패턴은 ValidationCompiler의 RE2만 사용한다.
    private static final Pattern DECIMAL=Pattern.compile("-?[0-9]++(?:[.][0-9]++)?");
    private StructuredValidation() {}

    private static String quote(String value) { return JsonMapper.shared().writeValueAsString(value); }
    private static String field(String id) { return "v["+quote(id)+"]"; }
    private static String length(Unit unit,String ref) {
        return (unit==Unit.CHAR?"size(":"jag.byteLen(")+ref+")";
    }

    static String expression(Rule rule) {
        var ref=field(rule.item());
        var check=switch (rule.condition()) {
            case Required _ -> ref+" != \"\"";
            case Allowed list -> "jag.oneOf("+ref+", "+list.values().stream().map(StructuredValidation::quote)
                    .collect(Collectors.joining(", "))+")";
            case Exact exact -> length(exact.unit(),ref)+" == "+exact.length();
            case Range range -> length(range.unit(),ref)+" >= "+range.min()+" && "+length(range.unit(),ref)+" <= "+range.max();
            case Regex regex -> ref+".matches("+quote(regex.pattern())+")";
            case Composite group -> group.terms().stream().map(StructuredValidation::term)
                    .collect(Collectors.joining(group.logic()==Logic.AND?" && ":" || "));
            case TypeCheck type -> switch (type.type()) {
                case STRING -> "true";
                case INTEGER -> ref+".matches(\"^-?[0-9]+$\")";
                case DECIMAL -> ref+".matches(\"^-?[0-9]+([.][0-9]+)?$\")";
                case DIGITS -> ref+".matches(\"^[0-9]+$\")";
                case BOOLEAN -> ref+".matches(\"^(true|false)$\")";
                case DATE -> "jag.date("+ref+")";
                case DATETIME -> "jag.datetime("+ref+")";
            };
            case Advanced custom -> custom.expression();
        };
        if (rule.condition() instanceof Required || rule.condition() instanceof Advanced) return check;
        return ref+" == \"\" || ("+check+")";
    }

    static String term(Term t) {
        var ref=field(t.item());
        return switch (t.op()) {
            case EQ -> ref+" == "+quote(t.value());
            case NE -> ref+" != "+quote(t.value());
            case EMPTY -> ref+" == \"\"";
            case NOT_EMPTY -> ref+" != \"\"";
            case STARTS -> ref+".startsWith("+quote(t.value())+")";
            case CONTAINS -> "jag.contains("+ref+", "+quote(t.value())+")";
            case GT, LT, GE, LE -> "jag."+t.op().name()+"("+ref+", "+quote(t.value())+")";
        };
    }

    /** 생성식 전용 함수다. 사용자 식에서는 이 함수로 진입할 수 없다. */
    static Predicate<String> operation(String name,List<String> arguments) {
        return switch (name) {
            case "oneOf" -> Set.copyOf(arguments)::contains;
            case "date" -> value->date(value,false);
            case "datetime" -> value->date(value,true);
            case "contains" -> value->value.contains(arguments.getFirst());
            default -> comparison(Operator.valueOf(name),arguments.getFirst());
        };
    }

    private static Predicate<String> comparison(Operator op,String operand) {
        if (!DECIMAL.matcher(operand).matches()) throw new IllegalArgumentException("크기 비교에는 숫자를 입력하세요.");
        var expected=new BigDecimal(operand);
        return value->{
            if (!DECIMAL.matcher(value).matches()) return false;
            int result=new BigDecimal(value).compareTo(expected);
            return switch (op) {
                case GT -> result>0;
                case GE -> result>=0;
                case LT -> result<0;
                case LE -> result<=0;
                default -> false;
            };
        };
    }

    private static boolean date(String value,boolean time) {
        if (value.length()!=(time?14:8) || value.startsWith("0000")) return false;
        try {
            if (time) LocalDateTime.parse(value,TIME);
            else LocalDate.parse(value,DATE);
            return true;
        } catch (DateTimeParseException invalid) {
            return false;
        }
    }
}
