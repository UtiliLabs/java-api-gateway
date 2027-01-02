package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.jspecify.annotations.NonNull;

/** 설정 메뉴별 편집 양식이다. 업무 모듈은 열·행 변환과 목록 선택만 제공하고 저장은 공통 엔진이 수행한다. */
public interface SettingsTemplate<T extends ConfigurationDocument> {
    /** 엑셀의 열 키, 표시 이름, 표시 폭이다. */
    record Column(String key,String title,int width,boolean numeric) {
        /** 코드·식별자와 주소는 숫자로 보이더라도 텍스트로 보존한다. */
        public Column(String key,String title,int width) { this(key,title,width,false); }
    }
    /** DATA를 첫 표로 둔다. 모든 시트의 첫 열은 부모 설정의 업무 ID다. */
    record Tab(String name,String guide,List<Column> columns,List<String> example,
               Set<String> identifiers,Set<String> clearable,List<String> comparisonKeys) {
        /** 변경 비교에는 기본적으로 부모 ID를 제외한 불변 식별자를 열 순서대로 사용한다. */
        public Tab(String name,String guide,List<Column> columns,List<String> example,
                   Set<String> identifiers,Set<String> clearable) {
            this(name,guide,columns,example,identifiers,clearable,columns.stream().map(column -> column.key())
                    .filter(k->identifiers.contains(k) && ("DATA".equals(name) || !"id".equals(k))).toList());
        }

        /** 안내와 실제 처리 규칙에 같은 키를 사용한다. 잘못 연결된 템플릿은 다운로드 전에 거절한다. */
        public Tab {
            columns=List.copyOf(columns);
            example=List.copyOf(example);
            identifiers=Set.copyOf(identifiers);
            clearable=Set.copyOf(clearable);
            comparisonKeys=List.copyOf(comparisonKeys);
            var keys=columns.stream().map(column -> column.key()).collect(java.util.stream.Collectors.toSet());
            if (columns.isEmpty() || !"id".equals(columns.getFirst().key()) || columns.size()!=keys.size()
                    || columns.size()!=example.size() || !keys.containsAll(identifiers) || !identifiers.contains("id")
                    || comparisonKeys.isEmpty() || !keys.containsAll(comparisonKeys)
                    || !keys.containsAll(clearable) || !java.util.Collections.disjoint(identifiers,clearable))
                throw new IllegalArgumentException("엑셀 열과 식별자·예시·비우기 항목이 일치하지 않습니다. "+name);
        }
    }
    /** 화면과 같은 형식으로 읽은 한 행이다. 오류는 원본 위치와 함께 반환한다. */
    record Row(String sheet,int number,Map<String,String> cells) {
        /** 선택 입력을 포함한 셀 원문이다. */
        public String get(String key) { return cells.getOrDefault(key,""); }
        /** 비어 있으면 해당 열로 사용자에게 안내한다. */
        public String required(String key) {
            if (get(key).isBlank()) throw error(key,"필수 입력입니다.");
            return get(key);
        }
        /** 숫자 표기와 범위는 단건 입력과 동일하게 판정한다. */
        public int integer(String key) {
            try { return Integer.parseInt(required(key)); }
            catch (NumberFormatException ex) { throw error(key,"정수로 입력하세요."); }
        }
        /** 전문 크기는 64비트 정수로 읽는다. */
        public long bytes(String key) {
            try { return Long.parseLong(required(key)); }
            catch (NumberFormatException ex) { throw error(key,"바이트 단위의 정수로 입력하세요."); }
        }
        /** 입력한 열에 오류를 연결한다. 업무 도메인에서 허용한 열거형 값만 사용한다. */
        public <E extends Enum<E>> @NonNull E choice(String key,Class<E> type) {
            try { return java.util.Objects.requireNonNull(Enum.valueOf(type,required(key))); }
            catch (IllegalArgumentException invalid) { throw error(key,"허용된 값은 "+java.util.Arrays.toString(type.getEnumConstants())+"입니다."); }
        }
        /** 빈 칸을 사용 중지로 처리하지 않는다. */
        public boolean flag(String key) {
            return switch (required(key)) {
                case "사용" -> true;
                case "미사용" -> false;
                default -> throw error(key,"사용 또는 미사용으로 입력하세요.");
            };
        }
        /** 입력값을 메시지에 넣지 않고 셀 위치만 전달한다. */
        public SafeFailure error(String key,String message) {
            return SafeFailure.invalid(sheet+"!"+number+"!"+key,message);
        }
    }

    /** 업무 유형과 메뉴, 스키마의 권위다. */
    ConfigurationType<T> type();
    /** 유형이 여러 개인 메뉴도 권한·승인·자료형이 같은 정의만 한 양식으로 다룬다. */
    default ConfigurationType<T> typeFor(Row row) { return type(); }

    /** 같은 양식에서 부모와 자식을 묶는 업무 키다. 저장용 내부 코드와 표시 코드를 분리할 수 있다. */
    default String parentKey(Row row) { return row.get("id"); }

    /** 검증 요청마다 권한을 확인한 운영 참조를 고정한다. 공유 Bean에 사용자별 상태를 저장하지 않는다. */
    default SettingsTemplate<T> forWorkbook(ManagementActor actor) { return this; }

    /** 실제 설정 저장소의 코드다. 일반 설정은 화면의 업무 ID와 같다. */
    default String storageCode(Row row) {
        var id=row.required("id");
        ConfigurationCode.require(id);
        return id;
    }

    /** 조회한 저장 유형과 업무 ID를 함께 유지한다. 업무 ID 접두사로 저장 유형을 추측하지 않는다. */
    record Selection<T extends ConfigurationDocument>(ConfigurationType<T> type,String code) {}

    /** 양식에 표시하는 한글 메뉴 이름이다. */
    String title();
    /** 부모 및 자식의 표 정의를 순서대로 제공한다. */
    List<Tab> tabs();
    /** 내려받을 수 있는 설정만 기존 화면과 같은 검색·정렬로 선택한다. */
    List<Selection<T>> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> query,int limit);
    /** 비밀·내부 권한을 포함하지 않는 편집용 행을 만든다. */
    Map<String,List<List<String>>> flatten(String id,T document);
    /** ID 하나에 속한 모든 행을 단건과 동일한 설정 문서로 조립한다. */
    T assemble(Row parent, Map<String,List<Row>> children);

    /** 수정 양식에 공개하지 않는 필드가 있으면 서버에서 읽은 같은 revision의 값만 유지한다. */
    default T mergeProtected(T incoming,T current) { return incoming; }

    /** 공통 사용 여부의 한글 표현이다. */
    static String flag(boolean value) { return value ? "사용" : "미사용"; }
}
