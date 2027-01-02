package io.utililabs.jag.configuration;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.catalog.CatalogImportRules;
import io.utililabs.jag.configuration.catalog.CommonCatalogService;
import io.utililabs.jag.configuration.catalog.CommonCodeQuery;
import io.utililabs.jag.configuration.catalog.CommonMessageQuery;
import io.utililabs.jag.configuration.catalog.web.CommonCatalogController;
import io.utililabs.jag.configuration.deployment.DeploymentQuery;
import io.utililabs.jag.configuration.deployment.web.DeploymentController;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ManagementGuard;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 관리 노드에서만 필요한 설정 모듈의 조회·저장 API를 조립한다. 게이트웨이 전용 인스턴스에는 만들지 않는다. */
@Configuration(proxyBeanMethods = false)
@Import({io.utililabs.jag.configuration.deployment.InstanceStatusQuery.class,
        io.utililabs.jag.configuration.deployment.InstanceMembership.class,
        io.utililabs.jag.configuration.deployment.InstanceReload.class,
        io.utililabs.jag.configuration.deployment.web.InstanceStatusController.class,PendingConfiguration.class, io.utililabs.jag.configuration.catalog.CatalogExport.class, CommonCatalogController.class,
        io.utililabs.jag.configuration.workbook.SettingsWorkbookService.class,
        io.utililabs.jag.configuration.workbook.web.SettingsWorkbookController.class,
        io.utililabs.jag.configuration.deployment.DeploymentRetry.class, RollbackService.class, io.utililabs.jag.configuration.deployment.DeploymentHistory.class, DeploymentController.class, CatalogImportRules.class})
public class ConfigurationAdminConfiguration {
    @Bean
    ConfigurationBatch configurationBatch(JdbcClient db, ConfigurationAuthority authority, ReleaseStore releases, ReleaseReader reader,
                                          RevisionStore revisions, DocumentCodec codec,
                                          java.util.List<ConfigurationImportRule<?>> rules) {
        return new ConfigurationBatch(db,authority,releases,reader,revisions,codec,rules);
    }

    @Bean
    CandidateAuthority candidateAuthority(JdbcClient db, ConfigurationAuthority authority, RevisionStore revisions,
                                           ReleaseStore releases, ReleaseReader reader, ActivationCoordinator coordinator, DocumentCodec codec) {
        return new CandidateAuthority(db, authority, revisions, releases, reader, coordinator, codec);
    }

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
