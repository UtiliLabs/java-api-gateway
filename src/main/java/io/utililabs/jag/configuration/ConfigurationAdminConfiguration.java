package io.utililabs.jag.configuration;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.catalog.CommonCatalogService;
import io.utililabs.jag.configuration.catalog.CommonCodeQuery;
import io.utililabs.jag.configuration.catalog.CommonMessageQuery;
import io.utililabs.jag.configuration.catalog.web.CommonCatalogController;
import io.utililabs.jag.configuration.deployment.DeploymentQuery;
import io.utililabs.jag.configuration.deployment.web.DeploymentController;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 관리 노드에서만 필요한 설정 모듈의 조회·저장 API를 조립한다. 게이트웨이 전용 인스턴스에는 만들지 않는다. */
@Configuration(proxyBeanMethods = false)
@Import({CommonCatalogController.class, DeploymentController.class})
public class ConfigurationAdminConfiguration {
    @Bean
    CommonCodeQuery commonCodeQuery(JdbcClient db, AdministratorDirectory directory, NodeSettings settings) {
        return new CommonCodeQuery(db, directory, settings.environment());
    }

    @Bean
    CommonMessageQuery commonMessageQuery(JdbcClient db, AdministratorDirectory directory, NodeSettings settings) {
        return new CommonMessageQuery(db, directory, settings.environment());
    }

    @Bean
    CommonCatalogService commonCatalogService(ManagementGuard guard, ConfigurationAuthority authority, ReleaseReader reader,
                                              AdministrationAudit audit) {
        return new CommonCatalogService(guard, authority, reader, audit);
    }

    @Bean
    DeploymentQuery deploymentQuery(JdbcClient db) {
        return new DeploymentQuery(db);
    }
}
