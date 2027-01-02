package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;

/** 외부 입력 후보의 소유 메뉴가 제공하는 필드·종속 권한 검증이다. 미등록 종류는 가져올 수 없다. */
public interface ConfigurationImportRule<T extends ConfigurationDocument> {
    /** 등록된 설정 형식 한 종류에 한 검사기만 연결한다. */
    ConfigurationType<T> type();

    /** 서버가 구별한 단건 입력이다. 공통 양식과 검증이 다른 보호 필드는 소유 메뉴가 따로 확인한다. */
    default void checkForm(ManagementActor actor,String code,T document,ConfigurationItem<T> before) {
        check(actor,code,document,before);
    }

    /** before가 없으면 신규다. 원문을 기록하거나 송신·저장하지 않는다. */
    void check(ManagementActor actor, String code, T document, ConfigurationItem<T> before);
}
