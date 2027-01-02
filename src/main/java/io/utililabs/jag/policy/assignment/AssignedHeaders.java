package io.utililabs.jag.policy.assignment;

import io.utililabs.jag.policy.AssignmentDocument.Base;
import io.utililabs.jag.policy.AssignmentDocument.Conflict;
import io.utililabs.jag.policy.AssignmentDocument.Rule;
import io.utililabs.jag.shared.RelayHeaderPolicy;
import java.util.*;

/** 같은 이름의 반복값을 개별 값으로 보존하고 충돌과 일치 여부는 대소문자 구분 없이 비교한다. */
final class AssignedHeaders {
    private final Map<String,List<String>> original=new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
    private final Map<String,List<String>> output=new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
    private final long limit;
    private long size=2;

    AssignedHeaders(Map<String,List<String>> input,Base base,long limit) {
        this.limit=limit;
        var excluded=RelayHeaderPolicy.excluded(input.entrySet().stream().filter(e->e.getKey().equalsIgnoreCase("Connection"))
                .flatMap(e->e.getValue().stream()).toList());
        for (var entry:input.entrySet()) {
            var name=entry.getKey();
            if (RelayHeaderPolicy.local(name) || excluded.contains(name.toLowerCase(Locale.ROOT))) continue;
            if (original.putIfAbsent(name,List.copyOf(entry.getValue()))!=null)
                throw new IllegalArgumentException("같은 이름의 Header를 한 목록으로 전달하세요.");
            if (base==Base.SAFE) replace(name,original.get(name));
        }
        // 본문을 해석할 때 필요한 형식·인코딩은 허용 목록에서도 임의로 제거하지 않는다.
        if (base==Base.ALLOWLIST) for (String name:List.of("Content-Type","Content-Encoding","Content-Range")) allow(name);
    }

    void apply(Rule rule,String value) {
        String key=rule.selector();
        switch (rule.action()) {
            case ALLOW -> allow(key);
            case DENY,DELETE -> remove(key);
            case RENAME -> {
                var old=output.get(key);
                if (old!=null && writable(rule.rename(),rule.conflict())) {
                    remove(key);
                    replace(rule.rename(),old);
                }
            }
            case SET,ADD -> {
                if (!writable(key,rule.conflict())) return;
                if (value==null || value.codePoints().anyMatch(c->Character.isISOControl(c) || c>255))
                    throw new IllegalArgumentException("Header 값의 문자 범위를 확인하세요.");
                if (rule.action()==io.utililabs.jag.policy.AssignmentDocument.Action.ADD && output.containsKey(key)) {
                    var values=new ArrayList<>(output.get(key));
                    values.add(value);
                    replace(key,List.copyOf(values));
                } else replace(key,List.of(value));
            }
            default -> throw new IllegalArgumentException("Header 동작을 확인하세요.");
        }
    }

    private void allow(String name) {
        if (original.containsKey(name) && !output.containsKey(name)) replace(name,original.get(name));
    }

    private boolean writable(String name,Conflict conflict) {
        if (!output.containsKey(name)) return true;
        if (conflict==Conflict.FAIL) throw new IllegalArgumentException("대상 Header가 이미 존재합니다.");
        return conflict==Conflict.CHANGE;
    }

    private void remove(String name) {
        var old=output.remove(name);
        if (old!=null) for (String value:old) size-=name.length()+4L+value.length();
    }

    private void replace(String name,List<String> values) {
        remove(name);
        for (String value:values) {
            size+=name.length()+4L+value.length();
            if (size>limit) throw new IllegalArgumentException("변경 후 Header 크기가 설정 한도를 넘습니다.");
        }
        output.put(name,values);
    }

    Map<String,List<String>> result() { return Collections.unmodifiableMap(output); }
}
