package io.utililabs.jag.configuration;

import java.util.ArrayList;
import java.util.List;
import javax.sql.DataSource;
import io.utililabs.jag.configuration.catalog.CatalogContributor;
import io.utililabs.jag.configuration.catalog.MessageContributor;
import io.utililabs.jag.configuration.deployment.ActivationCoordinator;
import io.utililabs.jag.configuration.deployment.NodeReconciler;
import io.utililabs.jag.configuration.deployment.NodeResult;
import io.utililabs.jag.configuration.node.NodeKeeper;
import io.utililabs.jag.configuration.node.NodeMembership;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.revision.VersionState;
import io.utililabs.jag.configuration.snapshot.SnapshotCompiler;
import io.utililabs.jag.configuration.snapshot.SnapshotRegistry;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 모든 역할의 인스턴스가 함께 쓰는 설정 엔진을 조립한다. 설정 종류와 계산기·자원 확장점은 각 모듈이 Bean으로 등록한다.
 * {@link NodeSettings}는 기동 설정을 읽는 조립 모듈이 제공한다.
 */
@Configuration(proxyBeanMethods = false)
public class ConfigurationModuleConfiguration {
    @Bean
    NodeReadiness nodeReadiness() {
        return new NodeReadiness();
    }

    @Bean
    LocalNode localNode() {
        return new LocalNode();
    }

    @Bean
    NodeMembership nodeMembership(JdbcClient db, TransactionTemplate transaction, NodeSettings settings) {
        return new NodeMembership(db, transaction, settings);
    }

    @Bean
    NodeKeeper nodeKeeper(NodeMembership membership, NodeSettings settings, LocalNode node, NodeReadiness readiness,
                          RuntimeInstallation installation) {
        return new NodeKeeper(membership, settings, node, readiness, installation);
    }

    @Bean
    DocumentCodec documentCodec(ObjectProvider<ConfigurationType<?>> types) {
        return new DocumentCodec(collect(types));
    }

    @Bean
    RevisionStore revisionStore(JdbcClient db, DocumentCodec codec) {
        return new RevisionStore(db, codec);
    }

    @Bean
    ReleaseStore releaseStore(JdbcClient db) {
        return new ReleaseStore(db);
    }

    @Bean
    ReleaseReader releaseReader(JdbcClient db, DocumentCodec codec) {
        return new ReleaseReader(db, codec);
    }

    @Bean
    SnapshotCompiler snapshotCompiler(ObjectProvider<SnapshotContributor<?>> contributors) {
        return new SnapshotCompiler(collect(contributors));
    }

    @Bean
    SnapshotRegistry snapshotRegistry() {
        return new SnapshotRegistry();
    }

    @Bean
    ActivationCoordinator activationCoordinator(JdbcClient db, TransactionTemplate transaction, ReleaseStore releases) {
        return new ActivationCoordinator(db, transaction, releases);
    }

    @Bean
    ConfigurationAuthority configurationAuthority(RevisionStore revisions, ReleaseStore releases, ReleaseReader reader,
                                                  SnapshotCompiler compiler, ActiveConfiguration active,
                                                  ActivationCoordinator coordinator) {
        return new ConfigurationAuthority(revisions, releases, reader, compiler, active, coordinator);
    }

    @Bean
    NodeReconciler nodeReconciler(DataSource source, JdbcClient db, TransactionTemplate transaction,
                                  NodeSettings settings, ReleaseReader reader,
                                  SnapshotCompiler compiler, SnapshotRegistry registry, ObjectProvider<SnapshotResource> resources,
                                  ActivationCoordinator coordinator, LocalNode node, NodeReadiness readiness,
                                  ObjectProvider<SecurityAuthorityObserver> observers) {
        return new NodeReconciler(source, db, transaction, settings.environment(), reader, compiler, registry,
                resources.orderedStream().toList(), coordinator, node, readiness, collect(observers));
    }

    @Bean
    ConfigurationType<?> commonCodeType() {
        return CatalogContributor.CODES;
    }

    @Bean
    ConfigurationType<?> commonMessageType() {
        return CatalogContributor.MESSAGES;
    }

    @Bean
    CatalogContributor catalogContributor(ObjectProvider<CodeGroupBinding> bindings) {
        return new CatalogContributor(collect(bindings));
    }

    @Bean
    MessageContributor messageContributor() {
        return new MessageContributor();
    }

    @Bean
    CodeGroupBinding objectKindCodes() {
        return CodeGroupBinding.of("OBJECT_KIND", ConfigurationKind.class);
    }

    @Bean
    CodeGroupBinding revisionCodes() {
        return CodeGroupBinding.of("REVISION", VersionState.class);
    }

    @Bean
    CodeGroupBinding releaseCodes() {
        return CodeGroupBinding.of("RELEASE", ReleaseStore.ReleaseState.class);
    }

    @Bean
    CodeGroupBinding nodeCodes() {
        return CodeGroupBinding.of("NODE", NodeMembership.State.class);
    }

    @Bean
    CodeGroupBinding nodeResultCodes() {
        return CodeGroupBinding.of("SYNC", NodeResult.class);
    }

    @Bean
    CodeGroupBinding environmentCodes() {
        return CodeGroupBinding.of("ENV", DeploymentEnvironment.class);
    }

    private static <T> List<T> collect(ObjectProvider<T> beans) {
        var found = new ArrayList<T>();
        beans.orderedStream().forEach(found::add);
        return found;
    }
}
