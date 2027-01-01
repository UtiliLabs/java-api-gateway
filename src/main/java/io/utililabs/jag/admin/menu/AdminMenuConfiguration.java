package io.utililabs.jag.admin.menu;

import io.utililabs.jag.admin.AdminModuleSettings;
import io.utililabs.jag.admin.menu.web.MenuController;
import io.utililabs.jag.admin.menu.web.TablePreferenceController;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 메뉴 관리와 개인 표 설정을 조립한다. */
@Configuration(proxyBeanMethods = false)
@Import({MenuController.class, TablePreferenceController.class})
public class AdminMenuConfiguration {
    @Bean
    MenuQuery menuQuery(JdbcClient db, AdministratorDirectory directory) {
        return new MenuQuery(db, directory);
    }

    @Bean
    MenuService menuService(ManagementGuard guard, JdbcClient db, MenuQuery menus, AdministrationAudit audit) {
        return new MenuService(guard, db, menus, audit);
    }

    @Bean
    TablePreferenceService tablePreferenceService(ManagementGuard guard, JdbcClient db, AdminModuleSettings settings) {
        return new TablePreferenceService(guard, db, settings.environment());
    }
}
