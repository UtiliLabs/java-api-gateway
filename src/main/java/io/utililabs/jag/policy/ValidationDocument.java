package io.utililabs.jag.policy;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import io.utililabs.jag.configuration.*;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 검증 조건은 등록 순서가 곧 평가 순서다. 추출 정의, 심사 전 변경, 운영본의 수명주기를 분리한다. */
public record ValidationDocument(String name,boolean enabled,ValueItemDocument.Direction direction,String description,
                                 String commandItem,int costLimit,List<Rule> rules) implements ConfigurationDocument {
    /** 요청·응답 검증은 같은 기능의 권한과 적용 세대를 쓴다. */
    public static final ConfigurationType<@NonNull ValidationDocument> TYPE=new ConfigurationType<>(
            ConfigurationKind.CEL,"value-validation",ValidationDocument.class,1,true,true);

    /** 유형별 필드 외 입력은 문서 코덱이 거절한다. 입력으로 Java 클래스 이름을 받지 않는다. */
    @JsonTypeInfo(use=JsonTypeInfo.Id.NAME,property="kind")
    @JsonSubTypes({
        @JsonSubTypes.Type(value=Required.class,name="REQUIRED"),
        @JsonSubTypes.Type(value=Allowed.class,name="ALLOWED"),
        @JsonSubTypes.Type(value=TypeCheck.class,name="TYPE"),
        @JsonSubTypes.Type(value=Exact.class,name="EXACT_LENGTH"),
        @JsonSubTypes.Type(value=Range.class,name="LENGTH"),
        @JsonSubTypes.Type(value=Regex.class,name="REGEX"),
        @JsonSubTypes.Type(value=Composite.class,name="COMPOSITE"),
        @JsonSubTypes.Type(value=Advanced.class,name="CEL")
    })
    public sealed interface Condition permits Required,Allowed,TypeCheck,Exact,Range,Regex,Composite,Advanced {}

    /** 값 누락과 빈 값을 실패로 처리한다. */
    public record Required() implements Condition {}
    /** 허용 목록의 각 값은 입력 그대로 비교한다. */
    public record Allowed(List<String> values) implements Condition {
        public Allowed { values=distinct(values,100,128); }
    }
    /** 값의 표시 형식이다. 숫자 문자열은 앞자리 0을 유지한다. */
    public enum DataType { STRING, INTEGER, DECIMAL, DIGITS, DATE, DATETIME, BOOLEAN }
    /** 지정한 표시 형식인지 확인한다. */
    public record TypeCheck(DataType type) implements Condition {
        public TypeCheck { Objects.requireNonNull(type); }
    }
    /** 정확한 길이는 단위가 필수다. */
    public record Exact(int length,ValueItemDocument.Unit unit) implements Condition {
        public Exact { checkLength(length,length,unit); }
    }
    /** 양쪽 경계를 모두 포함한다. */
    public record Range(int min,int max,ValueItemDocument.Unit unit) implements Condition {
        public Range { checkLength(min,max,unit); }
    }
    /** 등록 시점에 RE2로 컴파일한다. */
    public record Regex(String pattern) implements Condition {
        public Regex { text(pattern,256); }
    }
    /** 항목 비교 연산이다. 빈 값 판단 외에는 비교값을 지정한다. */
    public enum Operator { EQ, NE, CONTAINS, STARTS, EMPTY, NOT_EMPTY, GT, LT, GE, LE }
    /** 복합 조건의 결합 방식이다. */
    public enum Logic { AND, OR }
    /** 검사 대상과 별도로 적용 여부를 결정하는 조건에도 사용한다. */
    public record Term(String item,Operator op,String value) {
        public Term {
            ConfigurationCode.require(item);
            Objects.requireNonNull(op);
            if (op==Operator.EMPTY || op==Operator.NOT_EMPTY) {
                if (value!=null && !value.isEmpty()) throw invalid();
                value=null;
            } else text(value,128);
        }
    }
    /** 등록 순서의 조건을 단락 평가한다. */
    public record Composite(Logic logic,List<Term> terms) implements Condition {
        public Composite {
            Objects.requireNonNull(logic);
            if (terms==null || terms.size()<2 || terms.size()>5) throw invalid();
            terms=List.copyOf(terms);
        }
    }
    /** 고급 식의 참조 목록은 저장 시 실제 구문과 대조한다. */
    public record Advanced(String expression,List<String> references) implements Condition {
        public Advanced {
            if (expression==null || expression.isBlank() || expression.codePointCount(0,expression.length())>2000) throw invalid();
            references=List.copyOf(references);
            references.forEach(ConfigurationCode::require);
            if (new HashSet<>(references).size()!=references.size()) throw invalid();
        }
    }

    /** 적용 명령이 비어 있으면 전체 대상이다. 거래 실패 기록에는 원문 대신 오류 코드와 메시지만 남긴다. */
    public record Rule(String item,List<String> commands,Term when,Condition condition,String errorCode,String message) {
        public Rule {
            ConfigurationCode.require(item);
            Objects.requireNonNull(condition);
            commands=commands==null || commands.isEmpty()?List.of():distinct(commands,50,64);
            if (commands.stream().anyMatch(c->!c.matches("[a-zA-Z0-9_.:-]+"))
                    || errorCode==null || !errorCode.matches("[a-zA-Z0-9_.-]{1,32}")) throw invalid();
            text(message,200);
        }

        /** 원문 접근·삭제 방지·실행 계획에서 같은 참조를 사용한다. */
        public Set<String> references() {
            var refs=new LinkedHashSet<String>();
            refs.add(item);
            if (when!=null) refs.add(when.item());
            if (condition instanceof Composite group) group.terms().forEach(term->refs.add(term.item()));
            if (condition instanceof Advanced custom) refs.addAll(custom.references());
            return Collections.unmodifiableSet(refs);
        }
    }

    /** 권한이나 화면에서 누락된 입력도 승인 버전으로 저장되기 전에 거절한다. */
    public ValidationDocument {
        text(name,80);
        if (!name.equals(name.strip()) || direction==null || costLimit<1 || costLimit>10_000
                || rules==null || rules.isEmpty() || rules.size()>costLimit) throw invalid();
        if (description!=null && !description.isEmpty()) text(description,500);
        if (commandItem!=null) ConfigurationCode.require(commandItem);
        var errors=new HashSet<String>();
        record Key(String item,Set<String> commands,Term when,Condition condition) {}
        var unique=new HashSet<Key>();
        for (var rule:rules) {
            if (rule==null || commandItem==null && !rule.commands().isEmpty() || !errors.add(rule.errorCode())
                    || !unique.add(new Key(rule.item(),Set.copyOf(rule.commands()),rule.when(),rule.condition()))) throw invalid();
        }
        rules=List.copyOf(rules);
    }

    @Override public List<ConfigurationLink> links() {
        var refs=new TreeSet<String>();
        if (commandItem!=null) refs.add(commandItem);
        rules.forEach(rule->refs.addAll(rule.references()));
        var links=new ArrayList<ConfigurationLink>();
        for (var ref:refs) links.add(new ConfigurationLink("VALIDATE",Integer.toString(links.size()),
                ConfigurationKind.VALUE_ITEM,ref,direction.name()));
        return List.copyOf(links);
    }

    private static List<String> distinct(List<String> values,int max,int size) {
        if (values==null || values.isEmpty() || values.size()>max || new HashSet<>(values).size()!=values.size()) throw invalid();
        values.forEach(value->text(value,size));
        return List.copyOf(values);
    }

    private static void text(String value,int max) {
        if (value==null || value.isBlank() || value.codePointCount(0,value.length())>max
                || value.codePoints().anyMatch(Character::isISOControl)) throw invalid();
    }

    private static void checkLength(int min,int max,ValueItemDocument.Unit unit) {
        if (unit==null || min<0 || max<1 || min>max || max>65_536) throw invalid();
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("검증 규칙의 항목·명령코드·조건·오류 코드와 비용 한도를 확인하세요.");
    }
}
