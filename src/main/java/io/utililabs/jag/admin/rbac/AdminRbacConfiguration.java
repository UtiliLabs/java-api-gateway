package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.admin.AdminModuleSettings;
import io.utililabs.jag.admin.rbac.web.RoleGroupController;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 권한 계산과 권한 그룹 관리를 조립한다. */
@Configuration(proxyBeanMethods = false)
@Import(RoleGroupController.class)
public class AdminRbacConfiguration {
    @Bean
    AdminAccessQuery adminAccessQuery(JdbcClient db, AdminModuleSettings settings) {
        return new AdminAccessQuery(db, settings.environment(), settings.disabledMenus());
    }

    @Bean
    RoleAuthorityEvidence roleAuthorityEvidence(JdbcClient db, AdminModuleSettings settings) {
        return new RoleAuthorityEvidence(db, settings.environment());
    }

    @Bean
    RoleGroupQuery roleGroupQuery(JdbcClient db, AdministratorDirectory directory, AdminAccessQuery access,
                                  AdminModuleSettings settings) {
        return new RoleGroupQuery(db, directory, access, settings.environment());
    }

    @Bean
    OperatingChoiceService operatingChoiceService(ManagementGuard guard, JdbcClient db, AdministrationAudit audit) {
        return new OperatingChoiceService(guard, db, audit);
    }

    @Bean
    RoleGroupService roleGroupService(ManagementGuard guard, JdbcClient db, AdminAccessQuery access,
                                      AdminSessionService sessions, AdministrationAudit audit, AdminModuleSettings settings) {
        return new RoleGroupService(guard, db, access, sessions, audit, settings.environment());
    }
}
