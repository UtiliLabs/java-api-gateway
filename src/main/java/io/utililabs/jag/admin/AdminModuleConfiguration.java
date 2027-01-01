package io.utililabs.jag.admin;

import io.utililabs.jag.admin.guard.AdminGuardConfiguration;
import io.utililabs.jag.admin.identity.AdminIdentityConfiguration;
import io.utililabs.jag.admin.menu.AdminMenuConfiguration;
import io.utililabs.jag.admin.rbac.AdminRbacConfiguration;
import io.utililabs.jag.admin.session.AdminSessionConfiguration;
import io.utililabs.jag.admin.web.AdminWebConfiguration;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/**
 * 관리자 모듈의 공개 조립 지점이다. 관리 역할을 가진 노드만 불러오며, 기동 계층은 {@link AdminModuleSettings}만 제공한다.
 * 하위 업무의 구현 타입은 각 패키지의 조립 클래스가 소유한다.
 */
@Configuration(proxyBeanMethods = false)
@Import({AdminSessionConfiguration.class, AdminRbacConfiguration.class, AdminIdentityConfiguration.class,
        AdminMenuConfiguration.class, AdminGuardConfiguration.class, AdminWebConfiguration.class})
public class AdminModuleConfiguration {}
