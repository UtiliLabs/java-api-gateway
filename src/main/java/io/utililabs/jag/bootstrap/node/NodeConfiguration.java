package io.utililabs.jag.bootstrap.node;

import io.utililabs.jag.configuration.ConfigurationModuleConfiguration;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.InstallationCheck;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.configuration.RuntimeInstallation;
import javax.sql.DataSource;
import jakarta.servlet.ServletContext;
import java.nio.file.Path;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.info.BuildProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;

/** 역할과 관계없이 모든 인스턴스에 필요한 등록·설정 적용을 연결한다. */
@Configuration(proxyBeanMethods = false)
@Import(ConfigurationModuleConfiguration.class)
class NodeConfiguration {
    @Bean
    RuntimeInstallation runtimeInstallation(DataSource source, Environment env, NodeSettings settings,
                                            ObjectProvider<InstallationCheck> checks) {
        return new RuntimeInstallation(source, env.getRequiredProperty("jag.setup.schema"),
                env.getRequiredProperty("spring.datasource.username"), DeploymentEnvironment.valueOf(settings.environment()), checks.orderedStream().toList());
    }

    /** 배포 경로는 컨테이너가 정하고 제품 버전은 빌드가 남긴 값을 쓴다. */
    @Bean
    NodeSettings nodeSettings(Environment env, ServletContext context, ObjectProvider<BuildProperties> build) {
        var version = build.getIfAvailable();
        FeatureModule.configured(env);
        var server = TomcatConnectors.read(Path.of(env.getRequiredProperty("catalina.base")));
        return NodeSettingsReader.read(env, version == null ? "UNKNOWN" : version.getVersion(),
                context.getContextPath(), TomcatConnectors.validate(server, env));
    }
}
