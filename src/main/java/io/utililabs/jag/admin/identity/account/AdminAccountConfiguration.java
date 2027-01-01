package io.utililabs.jag.admin.identity.account;

import io.utililabs.jag.admin.AdminModuleSettings;
import io.utililabs.jag.admin.SetupLinkDelivery;
import io.utililabs.jag.admin.identity.mfa.AdminMfaService;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 관리자 계정 조회·등록·조치를 조립한다. 설정 링크 전달 수단이 연결되지 않은 설치에서는 등록과 초기화가 미리 거절된다. */
@Configuration(proxyBeanMethods = false)
public class AdminAccountConfiguration {
    @Bean
    AdminAccountAuthority adminAccountAuthority(JdbcClient db, AdminAccessQuery access, AdminModuleSettings settings) {
        return new AdminAccountAuthority(db, access, settings.environment());
    }

    @Bean
    AdminAccountQuery adminAccountQuery(JdbcClient db, PersonalDataProtection personal, AdministratorDirectory directory,
                                        AdminSessionService sessions, AdminAccountAuthority authority,
                                        AdminModuleSettings settings) {
        return new AdminAccountQuery(db, personal, directory, sessions, authority, settings.environment());
    }

    @Bean
    AdminAccountService adminAccountService(ManagementGuard guard, JdbcClient db, PersonalDataProtection personal,
                                            AdminSessionService sessions, AdminAccountAuthority authority,
                                            AdministrationAudit audit, AccountSetupLinks links,
                                            AdminModuleSettings settings) {
        return new AdminAccountService(guard, db, personal, sessions, authority, audit, links,
                settings.environment());
    }

    @Bean
    AdminAccountActionService adminAccountActionService(ManagementGuard guard, JdbcClient db,
                                                        PersonalDataProtection personal, AdminMfaService mfa,
                                                        AdminSessionService sessions, AdminAccountAuthority authority,
                                                        AdministrationAudit audit, AccountSetupLinks links,
                                                        AdminModuleSettings settings) {
        return new AdminAccountActionService(guard, db, personal, mfa, sessions, authority, audit, links,
                settings.environment());
    }

    @Bean
    AccountSetupLinks accountSetupLinks(JdbcClient db, ObjectProvider<SetupLinkDelivery> delivery) {
        return new AccountSetupLinks(db, delivery.getIfAvailable(() -> SetupLinkDelivery.UNAVAILABLE));
    }
}
