package io.utililabs.jag.policy.response;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import io.utililabs.jag.configuration.*;
import org.jspecify.annotations.NonNull;

/** 한 메뉴의 두 승인 유형을 명시적으로 구분한다. 파일명이나 정책 ID의 접두사로 유형을 추측하지 않는다. */
@JsonTypeInfo(use=JsonTypeInfo.Id.NAME,property="kind")
@JsonSubTypes({
        @JsonSubTypes.Type(value=ResponseDocument.class,name="CODE"),
        @JsonSubTypes.Type(value=ErrorMessageDocument.class,name="MESSAGE")
})
public sealed interface ResponseSetting extends ConfigurationDocument permits ResponseDocument,ErrorMessageDocument {
    /** 대상 응답과 자체 오류 매핑을 보관한다. */
    ConfigurationType<@NonNull ResponseSetting> CODE=type(ConfigurationKind.RESPONSE);
    /** 매핑에서 선택하는 업무 메시지다. */
    ConfigurationType<@NonNull ResponseSetting> MESSAGE=type(ConfigurationKind.MESSAGE);

    private static ConfigurationType<@NonNull ResponseSetting> type(@NonNull ConfigurationKind kind) {
        return new ConfigurationType<>(kind,"response-mapping",ResponseSetting.class,1,true,true);
    }

    /** 선택한 화면 유형과 실제 본문이 일치할 때만 같은 저장 권한을 적용한다. */
    default ConfigurationType<@NonNull ResponseSetting> definition() {
        return this instanceof ResponseDocument?CODE:MESSAGE;
    }
}
