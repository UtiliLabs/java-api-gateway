package io.utililabs.jag.audit;

import io.utililabs.jag.audit.admin.AdminAuditQuery;
import io.utililabs.jag.audit.admin.web.AdminAuditController;
import io.utililabs.jag.shared.AdministratorDirectory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 관리 노드에서 감사 기록기와 작업 이력 조회를 조립한다. 게이트웨이 전용 노드에는 등록하지 않는다. */
@Configuration(proxyBeanMethods = false)
@Import(AdminAuditController.class)
public class AuditModuleConfiguration {
    @Bean
    AdministrationAudit administrationAudit(JdbcClient db) {
        return new AdministrationAudit(db);
    }

    @Bean
    AdminAuditQuery adminAuditQuery(JdbcClient db, AdministratorDirectory directory) {
        return new AdminAuditQuery(db, directory);
    }
}
