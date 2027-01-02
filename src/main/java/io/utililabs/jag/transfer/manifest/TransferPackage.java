package io.utililabs.jag.transfer.manifest;

import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.shared.SafeFailure;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** 파일에 실을 수 있는 업무 설정만 허용한다. 서버 내부 객체 ID·보호 원문·키·계정은 포함하지 않는다. */
public record TransferPackage(int schema, UUID id, DeploymentEnvironment source, DeploymentEnvironment destination,
                              boolean includeReferences, List<Entry> items) {
    /** 하나의 관리 트랜잭션에서 전건 재검증한다. */
    public static final int MAX_ITEMS = io.utililabs.jag.configuration.ConfigurationBatch.MAX_OBJECTS;
    private static final Set<ConfigurationKind> TYPES = Set.of(ConfigurationKind.ADAPTER, ConfigurationKind.TRADE,
            ConfigurationKind.COMMON_CODE, ConfigurationKind.COMMON_MESSAGE);

    /** 원본과 대상이 같은 이관, 중복 ID와 지원하지 않는 스키마를 거절한다. */
    public TransferPackage {
        if (schema!=1 || id==null || source==null || destination==null || source==destination
                || items==null || items.isEmpty() || items.size()>MAX_ITEMS) throw invalid();
        var unique = new HashSet<String>();
        for (var item : items) {
            if (item==null || !unique.add(item.key().canonical())) throw invalid();
        }
        items = List.copyOf(items);
    }

    /** 목록을 조회한 시점의 원본 버전을 확인한다. */
    public record Selection(Key key,long revision) {
        /** 조회한 설정과 버전이 없는 내보내기를 허용하지 않는다. */
        public Selection {
            if (key==null || revision<1) throw invalid();
        }
    }

    /** 업무 ID의 대소문자 충돌 규칙을 DB와 공유한다. */
    public record Key(ConfigurationKind kind, String code) {
        /** 형식 오류와 이관 대상이 아닌 유형은 원본을 노출하지 않고 거부한다. */
        public Key {
            if (kind==null || !TYPES.contains(kind) || code==null || !code.matches("[A-Za-z0-9][A-Za-z0-9._:-]{1,96}")) {
                throw invalid();
            }
        }

        /** 파일 내부에서 같은 대상을 두 번 선택하지 못하게 한다. */
        public String canonical() {
            return kind.name() + "/" + code.toUpperCase(Locale.ROOT);
        }
    }

    /** 원본 revision은 비교용이며 대상 DB에 적용할 변경 번호로 사용하지 않는다. */
    public record Entry(Key key, int schema, long revision, JsonNode document) {
        /** 문서 내용은 대상 모듈이 등록한 형식과 실행 검증을 다시 통과해야 한다. */
        public Entry {
            if (key==null || schema!=1 || revision<1 || document==null || !document.isObject()) throw invalid();
        }

        @Override
        public String toString() {
            return key.kind() + " r" + revision;
        }
    }

    static SafeFailure invalid() {
        return SafeFailure.invalid("file","이관 파일의 버전·환경·항목·무결성을 확인하세요.");
    }
}
