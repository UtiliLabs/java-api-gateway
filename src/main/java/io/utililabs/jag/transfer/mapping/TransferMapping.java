package io.utililabs.jag.transfer.mapping;

import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.configuration.ConfigurationCode;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.transfer.manifest.TransferPackage;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** 업무 문서에서 지정한 통신 설정 참조만 바꾼다. 문자열 치환·임의 JSON 경로 입력은 허용하지 않는다. */
public final class TransferMapping {
    private TransferMapping() {}

    /** 수신·송신의 용도가 다른 키를 같은 이름으로 잘못 매핑하지 않도록 방향을 키에 포함한다. */
    public record Ref(String function,String adapter,String channel) {
        /** 선택항목 범위 검증은 이관 대상 환경에서 다시 실행한다. */
        public Ref {
            if (!"SERVER".equals(function) && !"CLIENT".equals(function)) throw invalid();
            ConfigurationCode.require(adapter);
            if (channel==null || channel.isBlank() || channel.length()>64) throw invalid();
        }
    }

    /** 이관 파일 속 참조와 대상 환경의 활성 참조다. */
    public record Replacement(Ref from,Ref to) {}

    /** 원본 패키지의 지정 항목을 아직 사용하지 않은 업무 ID로 등록한다. */
    public record Rename(TransferPackage.Key from,String code) {}

    /** 입력 파일 자체는 그대로 두고 새 문서에만 선택을 적용한다. */
    public static List<ConfigurationBatch.Input> mapped(TransferPackage file,List<Replacement> mappings) {
        return mapped(file,mappings,List.of());
    }

    /** 신규 ID는 원본 패키지 항목과 일대일로 대응한다. 원래 키와 교차하는 치환도 거절한다. */
    public static List<ConfigurationBatch.Input> mapped(TransferPackage file,List<Replacement> mappings,List<Rename> renames) {
        if (renames==null || renames.size()>file.items().size()) throw invalid();
        var original = new HashSet<TransferPackage.Key>();
        var names = new HashSet<String>();
        for (var item : file.items()) {
            original.add(item.key());
            names.add(item.key().canonical());
        }
        var codes = new HashMap<TransferPackage.Key,String>();
        for (var change : renames) {
            if (change==null || !original.contains(change.from()) || codes.put(change.from(),change.code())!=null
                    || !names.add(new TransferPackage.Key(change.from().kind(),change.code()).canonical())) {
                throw SafeFailure.invalid("renames","원본 ID와 중복되지 않는 신규 ID를 한 번만 지정하세요.");
            }
        }
        return map(file,mappings,new java.util.LinkedHashSet<>(),codes);
    }

    /** 매핑 화면에는 파일 자체가 가진 참조만 반환한다. */
    public static List<Ref> references(TransferPackage file) {
        var refs = new java.util.LinkedHashSet<Ref>();
        map(file,List.of(),refs,java.util.Map.of());
        return List.copyOf(refs);
    }

    private static List<ConfigurationBatch.Input> map(TransferPackage file,List<Replacement> mappings,HashSet<Ref> refs,java.util.Map<TransferPackage.Key,String> codes) {
        var lookup = new HashMap<Ref,Ref>();
        if (mappings==null || mappings.size()>256) throw invalid();
        for (var mapping : mappings) {
            if (mapping==null || mapping.from()==null || mapping.to()==null
                    || !mapping.from().function().equals(mapping.to().function())
                    || lookup.put(mapping.from(),mapping.to())!=null) throw invalid();
        }
        var used = new HashSet<Ref>();
        var result = new ArrayList<ConfigurationBatch.Input>();
        for (var item : file.items()) {
            var doc = item.document().deepCopy();
            if (item.key().kind()==ConfigurationKind.TRADE) {
                if (!doc.path("sources").isArray()) throw invalid();
                for (var ref : doc.path("sources")) apply(ref,"SERVER",lookup,used,refs,codes);
                apply(doc.path("target"),"CLIENT",lookup,used,refs,codes);
            }
            var key = item.key();
            result.add(new ConfigurationBatch.Input(key.kind(),codes.getOrDefault(key,key.code()),item.schema(),doc.toString(),codes.containsKey(key)));
        }
        if (used.size()!=lookup.size()) throw invalid();
        return List.copyOf(result);
    }

    private static void apply(JsonNode node,String function,HashMap<Ref,Ref> lookup,HashSet<Ref> used,HashSet<Ref> refs,java.util.Map<TransferPackage.Key,String> codes) {
        if (!(node instanceof ObjectNode object) || !node.path("adapter").isString() || !node.path("channel").isString()) {
            throw invalid();
        }
        var source = new Ref(function,node.path("adapter").asString(),node.path("channel").asString());
        // 미리보기·검증·저장 모두 같은 참조 상한을 적용한다.
        if (refs.add(source) && refs.size()>256) throw SafeFailure.invalid("mappings","참조가 너무 많습니다. 설정을 나누어 이관하세요.");
        var mapped = lookup.get(source);
        if (mapped!=null) {
            used.add(source);
            object.put("adapter",mapped.adapter());
            object.put("channel",mapped.channel());
        } else {
            // 명시적으로 고른 대상 환경 연결이 우선이다. 미지정 참조만 같은 파일의 새 Adapter ID를 따라간다.
            var code = codes.get(new TransferPackage.Key(ConfigurationKind.ADAPTER,source.adapter()));
            if (code!=null) object.put("adapter",code);
        }
    }

    private static SafeFailure invalid() {
        return SafeFailure.invalid("mappings","수신·송신 참조의 종류와 중복 또는 누락을 확인하세요.");
    }
}
