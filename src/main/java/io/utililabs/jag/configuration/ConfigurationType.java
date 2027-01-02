package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import java.util.Objects;

/**
 * 설정 종류 하나의 저장·적용 규칙이다. 소유 모듈이 Bean으로 등록하면 저장, 스냅샷, 이관, 엑셀이 같은 정의를 쓴다.
 *
 * @param kind DB에 저장하는 종류
 * @param menu 소유 메뉴 ID. 권한 판정과 인스턴스별 적용 상태의 영역 코드로 쓴다
 * @param document 내용의 타입
 * @param schema 내용의 형식 버전. 칸의 뜻이 바뀌면 올리고 이전 형식을 읽는 변환을 함께 둔다
 * @param approval 기본 신청 절차 사용 여부. 거짓이어도 행위별 결재 설정과 동기화 권한을 적용한다
 * @param separateStatus 내용 변경과 사용 상태 변경의 결재 정책을 각각 확인하는 설정 구조인지 여부
 * @param gateway 게이트웨이 인스턴스가 있어야 적용할 수 있는지. 공통 코드처럼 관리 콘솔만으로 충분하면 거짓이다
 */
public record ConfigurationType<T extends ConfigurationDocument>(@NonNull ConfigurationKind kind, String menu, Class<T> document,
                                                                int schema, boolean approval, boolean gateway,
                                                                boolean separateStatus) {
    /** 기존 승인 대상 설정은 상태 변경을 별도로 판정한다. 관리 설정의 별도 상태 지원은 명시한다. */
    public ConfigurationType(@NonNull ConfigurationKind kind,String menu,Class<T> document,
                             int schema,boolean approval,boolean gateway) {
        this(kind,menu,document,schema,approval,gateway,approval);
    }

    /** 종류·메뉴·내용 타입은 필수이고 형식 버전은 1부터다. */
    public ConfigurationType {
        Objects.requireNonNull(kind);
        Objects.requireNonNull(menu);
        Objects.requireNonNull(document);
        if (schema < 1) {
            throw new IllegalArgumentException("형식 버전은 1부터 시작합니다.");
        }
    }
}
