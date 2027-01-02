package io.utililabs.jag.admin.identity;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.admin.AdminKeyInspection;
import io.utililabs.jag.admin.AdminModuleSettings;
import io.utililabs.jag.admin.identity.account.AdminAccountConfiguration;
import io.utililabs.jag.admin.identity.infrastructure.JdbcAdminAccountRepository;
import io.utililabs.jag.admin.identity.mfa.AdminMfaService;
import io.utililabs.jag.admin.identity.password.AdminPasswordEncoder;
import io.utililabs.jag.admin.identity.web.AdminAccountController;
import io.utililabs.jag.admin.identity.web.AdminLoginController;
import io.utililabs.jag.admin.identity.web.MyAccountController;
import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 로그인·내 계정·관리자 계정 서비스를 조립한다. 비밀번호 계산기는 동시 실행 상한을 공유하도록 하나만 만든다.
 * 보호 키를 불러오지 못하면 로그인할 수 없는 상태로 기동하지 않고 기동을 멈춘다.
 */
@Configuration(proxyBeanMethods = false)
@Import({AdminAccountConfiguration.class, AdminLoginController.class, MyAccountController.class,
        AdminAccountController.class})
public class AdminIdentityConfiguration {
    @Bean
    AdminKeyInspection adminKeyInspection(JdbcClient db, MfaProtection mfa, PersonalDataProtection personal) {
        return new AdminKeyInspection(db, mfa, personal);
    }

    @Bean
    JdbcAdminAccountRepository adminAccountRepository(JdbcClient db) {
        return new JdbcAdminAccountRepository(db);
    }

    @Bean
    AdminPasswordEncoder adminPasswordEncoder() {
        return new AdminPasswordEncoder();
    }

    @Bean
    MfaProtection mfaProtection(Environment env, AdminModuleSettings settings) {
        return MfaProtection.load(env, DeploymentEnvironment.valueOf(settings.environment()));
    }

    @Bean
    PersonalDataProtection personalDataProtection(Environment env, AdminModuleSettings settings) {
        return PersonalDataProtection.load(env, DeploymentEnvironment.valueOf(settings.environment()));
    }

    @Bean
    AdministratorDirectory administratorDirectory(JdbcClient db, PersonalDataProtection personal) {
        return new AdminDirectoryQuery(db, personal);
    }

    @Bean
    AdminMfaService adminMfaService(JdbcClient db, MfaProtection mfa) {
        return new AdminMfaService(db, mfa);
    }

    @Bean
    AdminLoginFailures adminLoginFailures(JdbcAdminAccountRepository accounts, AdministrationAudit audit,
                                          @NonNull PlatformTransactionManager transactions, AdminModuleSettings settings) {
        return new AdminLoginFailures(accounts, audit, transaction(transactions, 5), settings.environment());
    }

    @Bean
    AdminReauthentication adminReauthentication(JdbcAdminAccountRepository accounts, AdminPasswordEncoder passwords,
                                                AdminLoginFailures failures) {
        return new AdminReauthentication(accounts, passwords, failures);
    }

    @Bean
    SessionViewQuery sessionViewQuery(JdbcAdminAccountRepository accounts, PersonalDataProtection personal,
                                      AdminAccessQuery access, AdminModuleSettings settings) {
        return new SessionViewQuery(accounts, personal, access, settings.environment(), settings.modules());
    }

    @Bean
    AdminAuthenticationService adminAuthenticationService(JdbcAdminAccountRepository accounts,
            AdminSessionService sessions, AdminMfaService mfa, AdminPasswordEncoder passwords, AdminLoginFailures failures,
            AdminAccessQuery access, SessionViewQuery views, AdministrationAudit audit,
            @NonNull PlatformTransactionManager transactions, AdminModuleSettings settings) {
        return new AdminAuthenticationService(accounts, sessions, mfa, passwords, failures, access, views, audit,
                transaction(transactions, 10), settings.environment());
    }

    @Bean
    MyAccountService myAccountService(ManagementGuard guard, JdbcClient db, PersonalDataProtection personal,
            AdminAuthenticationService authentication, AdminMfaService mfa, AdminSessionService sessions,
            AdminAccessQuery access, AdminLoginFailures failures, AdministrationAudit audit) {
        return new MyAccountService(guard, db, personal, authentication, mfa, sessions, access, failures, audit);
    }

    private static TransactionTemplate transaction(@NonNull PlatformTransactionManager transactions, int seconds) {
        var template = new TransactionTemplate(transactions);
        template.setTimeout(seconds);
        return template;
    }
}
