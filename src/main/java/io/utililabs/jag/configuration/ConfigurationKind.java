package io.utililabs.jag.configuration;

/**
 * 버전으로 관리하는 설정의 종류다. DB {@code config_object.object_type}에 이 이름으로 저장하므로 배포한 뒤에는 바꾸지 않는다.
 * 공통 코드 OBJECT_KIND와 1:1이다. 메뉴와 권한 그룹은 관리자 모듈의 표가 원천이라 승인·감사 대상 종류로만 쓴다.
 */
public enum ConfigurationKind {
    ADAPTER, TRADE, VALUE_ITEM, GID_ORDER, CEL, FORWARD, RESPONSE, TRAFFIC, CAPACITY_GROUP, TIMEOUT, HEALTH, CB, RETRY, ASYNC, LOG,
    AUTH_SERVER, ACCESS_POLICY, REFRESH_POLICY, SCOPE, KEY_ASSET, MESSAGE, COMMON_CODE, COMMON_MESSAGE, BUSINESS_IDP,
    ALERT_CHANNEL, ALERT_RULE, MENU, RBAC, SCHEDULE, CALENDAR, CLIENT
}
