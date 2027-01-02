package io.utililabs.jag.policy.assignment;

import io.utililabs.jag.policy.AssignmentDocument.*;
import io.utililabs.jag.policy.ValueItemDocument.ValueType;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.util.*;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** 원본은 검증과 추출이 공유한다. 실제 변경이 있을 때만 복사하며 전체 문서·배열의 대체를 금지한다. */
final class AssignedJson {
    private static final JsonMapper WRITER=JsonMapper.builder().build();
    private final ObjectNode original;
    private ObjectNode changed;

    AssignedJson(JsonNode root,Map<String,List<String>> headers) {
        if (!(root instanceof ObjectNode object)) throw invalid();
        var types=new ArrayList<String>();
        for (var entry:headers.entrySet()) {
            switch (entry.getKey().toLowerCase(Locale.ROOT)) {
                case "content-type" -> types.addAll(entry.getValue());
                case "content-encoding" -> {
                    if (entry.getValue().stream().anyMatch(value->!"identity".equalsIgnoreCase(value))) throw invalid();
                }
                case "content-range","signature","signature-input","digest","content-md5","content-digest",
                        "repr-digest","etag" -> throw invalid();
                default -> { /* 업무 헤더는 본문 형식과 무관하다. */ }
            }
        }
        if (types.size()!=1) throw invalid();
        var parts=types.getFirst().toLowerCase(Locale.ROOT).split(";",-1);
        var media=parts[0].strip();
        if (!"application/json".equals(media) && !(media.startsWith("application/") && media.endsWith("+json")))
            throw invalid();
        for (int i=1;i<parts.length;i++) {
            var parameter=parts[i].strip().replace(" ","");
            if (!parameter.equals("charset=utf-8") && !parameter.equals("charset=\"utf-8\"")) throw invalid();
        }
        original=object;
    }

    void apply(Rule rule,List<String> path,String value,ValueType type) {
        if (rule.action()==Action.KEEP) return;
        var parent=parent(changed==null?original:changed,path);
        var field=path.getLast();
        var old=parent.get(field);
        if (old!=null && (old.isObject() || old.isArray())) throw invalid();
        if (rule.action()==Action.REMOVE && old==null) return;
        if (rule.action()==Action.SET && old!=null) {
            if (rule.conflict()==Conflict.KEEP) return;
            if (rule.conflict()==Conflict.FAIL) throw invalid();
            if (!old.isNull() && !switch (type) {
                case STRING -> old.isString();
                case NUMBER -> old.isNumber();
                case BOOLEAN -> old.isBoolean();
            }) throw invalid();
        }
        if (changed==null) {
            changed=original.deepCopy();
            parent=parent(changed,path);
        }
        if (rule.action()==Action.REMOVE) parent.remove(field);
        else {
            if (value==null || !type.accepts(value)) throw invalid();
            switch (type) {
                case STRING -> parent.put(field,value);
                case BOOLEAN -> parent.put(field,Boolean.parseBoolean(value));
                case NUMBER -> parent.put(field,new BigDecimal(value));
            }
        }
    }

    private static ObjectNode parent(ObjectNode node,List<String> path) {
        for (int i=0;i<path.size()-1;i++) {
            if (!(node.get(path.get(i)) instanceof ObjectNode next)) throw invalid();
            node=next;
        }
        return node;
    }

    byte[] result(byte[] originalBytes,int limit) {
        if (changed==null) return originalBytes;
        var output=new LimitedOutput(limit);
        try {
            WRITER.writeValue(output,changed);
            return output.toByteArray();
        } catch (JacksonException error) {
            throw invalid();
        } finally {
            output.erase();
        }
    }

    /** 인코딩 중 크기 초과 시 즉시 중단한다. 예외 경로에서도 임시 배열에 업무값을 남기지 않는다. */
    private static final class LimitedOutput extends ByteArrayOutputStream {
        private final int limit;
        LimitedOutput(int limit) { this.limit=limit; }
        @Override public void write(int value) {
            if (count>=limit) throw invalid();
            super.write(value);
        }
        @Override public void write(byte[] bytes,int offset,int length) {
            if (length>limit-count) throw invalid();
            super.write(bytes,offset,length);
        }
        void erase() { Arrays.fill(buf,(byte)0); }
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("JSON 본문의 형식·경로·충돌·크기를 확인하세요.");
    }
}
