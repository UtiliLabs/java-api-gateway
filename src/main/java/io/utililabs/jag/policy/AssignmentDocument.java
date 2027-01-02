package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.shared.RelayHeaderPolicy;
import io.utililabs.jag.policy.ValueItemDocument.Direction;
import io.utililabs.jag.policy.ValidationDocument.Term;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 전달 정책은 승인한 방향과 명시한 위치에만 적용한다. 원본 수신 정보나 외부 자격 증명을 설정에 포함하지 않는다. */
public record AssignmentDocument(String name,boolean enabled,Direction direction,String description,
                                 Base base,List<Rule> rules) implements ConfigurationDocument {
    /** 검증 설정과 동일한 신청·승인 체계를 이용하되 권한 메뉴를 분리한다. */
    public static final ConfigurationType<@NonNull AssignmentDocument> TYPE=new ConfigurationType<>(
            ConfigurationKind.FORWARD,"value-assignment",AssignmentDocument.class,1,true,true);

    /** 안전 기본 전달과 허용 목록 전달을 구분한다. */
    public enum Base { SAFE, ALLOWLIST }
    /** 본문 변경은 명시 승인된 JSON 위치만 허용한다. */
    public enum Target { HEADER, JSON_BODY }
    /** TID와 GID, 내부 키는 거래 문맥에서만 가져온다. */
    public enum Source { ITEM, TRACE_ID, UID, FIXED, NONE, GID }
    /** 대상 값이 존재할 때 처리할 방식이다. */
    public enum Conflict { KEEP, CHANGE, FAIL }
    /** SET은 두 목적지가 공유하고 그 외는 목적지별로 구분한다. */
    public enum Action {
        ADD, DELETE, RENAME, SET, ALLOW, DENY, KEEP, REMOVE;

        /** 입력 검사와 공통 코드 동기화가 같은 허용 목록을 참조한다. */
        public static Set<Action> allowed(Target target) {
            return target==Target.HEADER?HEADER:BODY;
        }

        private static final Set<Action> HEADER=Set.of(ADD,DELETE,RENAME,SET,ALLOW,DENY);
        private static final Set<Action> BODY=Set.of(SET,KEEP,REMOVE);
    }

    /** 전달 조건은 검증과 같은 등록 항목 비교를 쓴다. 순서는 리스트 위치로 확정한다. */
    public record Rule(Target target,String selector,Action action,String rename,Source source,String item,
                       String fixed,Conflict conflict,Term when) {
        public Rule {
            if (target==null || action==null || source==null || conflict==null) throw invalid();
            if (!Action.allowed(target).contains(action)) throw invalid();
            if (target==Target.HEADER) RelayHeaderPolicy.requireWritable(selector);
            else path(selector);
            if (action==Action.RENAME) {
                RelayHeaderPolicy.requireWritable(rename);
                if (rename.equalsIgnoreCase(selector)) throw invalid();
            } else if (rename!=null) throw invalid();
            if ((action==Action.ADD || action==Action.SET)!=(source!=Source.NONE)) throw invalid();
            if (source==Source.ITEM) ConfigurationCode.require(item);
            else if (item!=null) throw invalid();
            if (source==Source.FIXED) {
                // 고정 문자열은 운영 전송 때와 같은 문자 범위를 저장 시 검사한다. 자격 증명은 송신 인증에서만 관리한다.
                if (fixed==null || fixed.isBlank() || fixed.codePoints().anyMatch(c->Character.isISOControl(c)
                        || target==Target.HEADER && c>255))
                    throw new IllegalArgumentException("고정값과 대상 위치의 문자 범위를 확인하세요.");
                if (credential(selector) || fixed.stripLeading().matches("(?i)(bearer|basic) +.+"))
                    throw new IllegalArgumentException("인증 정보는 고정값 대신 송신 인증 설정에 등록하세요.");
            } else if (fixed!=null) throw invalid();
        }

        /** 진단 로그에 고정값과 비교값을 노출하지 않는다. */
        @Override public String toString() { return target+" "+action+" "+source; }
    }

    // Header와 JSON 모두 대소문자와 구분자만 바꾼 인증 필드를 제한한다.
    private static boolean credential(String selector) {
        for (String part:selector.split("/")) {
            var name=part.replace("-","").replace("_","").toLowerCase(Locale.ROOT);
            if (name.endsWith("password") || name.endsWith("token") || name.endsWith("secret")
                    || name.endsWith("apikey") || name.endsWith("privatekey") || name.endsWith("authorization")) return true;
        }
        return false;
    }

    /** JSON은 객체의 단일 필드만 허용한다. 중간 요소를 임의로 만들거나 배열 전체를 바꾸지 않는다. */
    public static List<String> path(String selector) {
        var pointer=RequestValueReader.pointer(selector);
        var result=new ArrayList<String>();
        for (var escaped:pointer.substring(1).split("/",-1)) {
            var key=escaped.replace("~1","/").replace("~0","~");
            if (key.isBlank() || key.codePoints().anyMatch(Character::isISOControl) || key.contains("*")
                    || RequestValueReader.PROTECTED.contains(key.toLowerCase(Locale.ROOT))) throw invalid();
            result.add(key);
        }
        return List.copyOf(result);
    }

    /** 문서가 비었거나 제어 문자를 포함하면 승인 전에 거절한다. */
    public AssignmentDocument {
        if (name==null || name.isBlank() || !name.equals(name.strip()) || name.codePointCount(0,name.length())>80
                || name.codePoints().anyMatch(Character::isISOControl) || direction==null || base==null
                || rules==null || rules.isEmpty()) throw invalid();
        if (description!=null && (description.length()>500 || description.codePoints().anyMatch(Character::isISOControl)))
            throw invalid();
        rules=List.copyOf(rules);
        if (new HashSet<>(rules).size()!=rules.size()) throw invalid();
    }

    @Override public List<ConfigurationLink> links() {
        var keys=new TreeSet<String>();
        for (var rule:rules) {
            if (rule.item()!=null) keys.add(rule.item());
            if (rule.when()!=null) keys.add(rule.when().item());
        }
        var links=new ArrayList<ConfigurationLink>();
        for (var key:keys) links.add(new ConfigurationLink("INSERT",Integer.toString(links.size()),
                ConfigurationKind.VALUE_ITEM,key,direction.name()));
        return List.copyOf(links);
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("값 설정 방향·동작·출처·목적지와 중복 여부를 확인하세요.");
    }
}
