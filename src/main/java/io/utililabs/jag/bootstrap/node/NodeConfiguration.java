package io.utililabs.jag.bootstrap.node;

import io.utililabs.jag.configuration.ConfigurationModuleConfiguration;
import io.utililabs.jag.configuration.NodeSettings;
import jakarta.servlet.ServletContext;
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
    /** 배포 경로는 컨테이너가 정하고 제품 버전은 빌드가 남긴 값을 쓴다. */
    @Bean
    NodeSettings nodeSettings(Environment env, ServletContext context, ObjectProvider<BuildProperties> build) {
        var version = build.getIfAvailable();
        return NodeSettingsReader.read(env, version == null ? "UNKNOWN" : version.getVersion(), context.getContextPath());
    }
}
