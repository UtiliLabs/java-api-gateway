package io.utililabs.jag.policy.communication;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import io.utililabs.jag.configuration.*;
import org.jspecify.annotations.NonNull;

/** 통신 정책은 종류마다 하나의 입력 계약만 받는다. 사용하지 않는 유형의 값을 같은 문서에 남기지 않는다. */
@JsonTypeInfo(use=JsonTypeInfo.Id.NAME,property="kind")
@JsonSubTypes({
        @JsonSubTypes.Type(value=TimeoutPolicy.class,name="TIMEOUT"),
        @JsonSubTypes.Type(value=HealthPolicy.class,name="HEALTH"),
        @JsonSubTypes.Type(value=CircuitPolicy.class,name="CB"),
        @JsonSubTypes.Type(value=RetryPolicy.class,name="RETRY"),
        @JsonSubTypes.Type(value=AsyncPolicy.class,name="ASYNC")
})
public sealed interface CommunicationPolicy extends ConfigurationDocument
        permits TimeoutPolicy,HealthPolicy,CircuitPolicy,RetryPolicy,AsyncPolicy {
    /** 저장 종류는 DB의 설정 종류와 동일하다. */
    enum Kind {
        TIMEOUT, HEALTH, CB, RETRY, ASYNC;

        private final ConfigurationType<@NonNull CommunicationPolicy> type=new ConfigurationType<>(
                ConfigurationKind.valueOf(name()),"communication-policies",CommunicationPolicy.class,1,false,true,true);

        /** 단건과 설정 파일이 동일한 저장·승인 경계를 사용한다. */
        public ConfigurationType<@NonNull CommunicationPolicy> type() { return type; }
    }

    /** 요청자가 보낸 ID 접두사를 근거로 권한을 결정하지 않는다. */
    default Kind typeKey() {
        return switch (this) {
            case TimeoutPolicy _ -> Kind.TIMEOUT;
            case HealthPolicy _ -> Kind.HEALTH;
            case CircuitPolicy _ -> Kind.CB;
            case RetryPolicy _ -> Kind.RETRY;
            case AsyncPolicy _ -> Kind.ASYNC;
        };
    }

    /** 모든 입력 경로에서 공통 이름 규칙을 적용한다. */
    static void checkName(String name) {
        if (name==null || name.isBlank() || !name.strip().equals(name) || name.length()>100
                || name.codePoints().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("정책 이름을 공백 없이 시작하고 100자 이내로 입력하세요.");
    }
}
