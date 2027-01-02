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
 * @param approval 승인 대상인지. 거짓이면 저장이 곧 적용이다
 * @param gateway 게이트웨이 인스턴스가 있어야 적용할 수 있는지. 공통 코드처럼 관리 콘솔만으로 충분하면 거짓이다
 */
public record ConfigurationType<T extends ConfigurationDocument>(@NonNull ConfigurationKind kind, String menu, Class<T> document,
                                                                int schema, boolean approval, boolean gateway) {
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
