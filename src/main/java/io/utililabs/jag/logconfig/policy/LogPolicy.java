package io.utililabs.jag.logconfig.policy;

import io.utililabs.jag.configuration.*;
import java.util.List;
import java.util.Objects;
import org.jspecify.annotations.NonNull;

/** 한 종류·한 범위의 로그 설정이다. 공통 정책은 비활성화 대신 수집 방식 또는 레벨을 OFF로 정한다. */
public record LogPolicy(Kind kind,Scope scope,String target,boolean enabled,DatabaseCapture capture,
                        DatabaseDefaults database,DatabaseOverride override,Level level,FileDefaults file) implements ConfigurationDocument {
    /** DB와 파일은 같은 관리 메뉴와 버전 저장기를 쓴다. */
    public static final ConfigurationType<@NonNull LogPolicy> TYPE =
            new ConfigurationType<>(ConfigurationKind.LOG,"log-settings",LogPolicy.class,1,false,true,true);

    /** 각 유형의 공통 정책은 설치 시 생성하며 운영 중 ID를 바꾸지 않는다. */
    public enum Kind {
        DB("LOG-DEFAULT"), FILE("FLOG-DEFAULT");
        private final String code;
        Kind(String code) { this.code=code; }
        /** 화면 표시 이름과 무관한 환경 정책 참조 키다. */
        public String code() { return code; }
    }
    /** NODE는 등록 인스턴스, API는 거래 정의를 가리킨다. */
    public enum Scope { ENV, NODE, ADAPTER, API }
    /** 상속은 예외에서만 선택할 수 있다. */
    public enum Level { INHERIT, TRACE, DEBUG, INFO, WARN, ERROR, OFF }

    /** 단건·엑셀·기동 시 다른 유형의 보호 필드가 섞인 문서는 거절한다. */
    public LogPolicy {
        Objects.requireNonNull(kind);
        Objects.requireNonNull(scope);
        boolean common=scope==Scope.ENV;
        if (common ? target!=null || !enabled : target==null || target.isBlank() || !target.equals(target.strip()))
            throw new IllegalArgumentException("환경 공통 또는 예외 대상을 확인하세요.");
        if (kind==Kind.DB) {
            if (scope==Scope.NODE || common!=(capture!=null) || common!=(database!=null)
                    || common==(override!=null) || level!=null || file!=null)
                throw new IllegalArgumentException("DB 로그 범위와 수집 설정을 확인하세요.");
        } else if (scope==Scope.API || override!=null || level==null || common!=(file!=null) || capture!=null || database!=null
                || common && level==Level.INHERIT) {
            throw new IllegalArgumentException("파일 로그 범위와 레벨을 확인하세요.");
        }
    }

    @Override public String name() {
        return (kind==Kind.DB ? "DB 로그" : "파일 로그")+" · "+(target==null ? "환경 공통" : target);
    }

    @Override public List<ConfigurationLink> links() {
        if (scope==Scope.ENV) return List.of();
        var parent=ConfigurationLink.to("LOG_DEFAULT",ConfigurationKind.LOG,kind.code());
        if (scope==Scope.NODE) return List.of(parent);
        return List.of(parent,ConfigurationLink.to("LOG_TARGET",
                scope==Scope.API ? ConfigurationKind.TRADE : ConfigurationKind.ADAPTER,target));
    }
}
