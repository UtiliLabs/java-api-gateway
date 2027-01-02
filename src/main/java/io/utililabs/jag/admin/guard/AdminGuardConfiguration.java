package io.utililabs.jag.admin.guard;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.admin.AdminModuleSettings;
import io.utililabs.jag.admin.identity.AdminReauthentication;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 요청 가드를 조립한다. 다른 업무 모듈은 {@link ManagementGuard} 계약만 주입받는다. */
@Configuration(proxyBeanMethods = false)
public class AdminGuardConfiguration {
    @Bean
    io.utililabs.jag.shared.ScheduledManagementAccess scheduledManagementAccess(JdbcClient db,AdminAccessQuery access,
            AdminSessionService sessions,AdminModuleSettings settings) {
        return new ScheduledAdminAccess(db,access,sessions,settings.environment());
    }

    @Bean
    AdminChangeLedger adminChangeLedger(JdbcClient db, AdministrationAudit audit, @NonNull PlatformTransactionManager transactions,
                                        AdminModuleSettings settings) {
        var separate = new TransactionTemplate(transactions);
        separate.setTimeout(5);
        return new AdminChangeLedger(db, audit, separate, settings.environment());
    }

    @Bean
    ManagementGuard managementGuard(JdbcClient db, @NonNull PlatformTransactionManager transactions, AdminSessionService sessions,
                                    AdminAccessQuery access, AdminReauthentication reauthentication,
                                    AdminChangeLedger ledger, AdminModuleSettings settings,
                                    io.utililabs.jag.configuration.ActiveConfiguration active) {
        return new AdminRequestGuard(db, transactions, sessions, access, reauthentication, ledger, settings.environment(),active);
    }
}
