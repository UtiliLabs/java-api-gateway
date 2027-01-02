package io.utililabs.jag.transfer;

import io.utililabs.jag.keymaterial.TransferProtection;
import io.utililabs.jag.transfer.application.ArtifactExpiry;
import io.utililabs.jag.transfer.application.TransferHistory;
import io.utililabs.jag.transfer.application.TransferImport;
import io.utililabs.jag.transfer.application.TransferService;
import io.utililabs.jag.transfer.application.TransferLimits;
import io.utililabs.jag.transfer.web.TransferController;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Lazy;
import org.springframework.core.env.Environment;

/** 관리 노드 이관 API와 만료 정리만 조립한다. 다른 관리 기능은 이관 키 없이도 기동한다. */
@Configuration(proxyBeanMethods = false)
@Import({TransferLimits.class,TransferController.class,TransferImport.class,TransferService.class,TransferHistory.class,ArtifactExpiry.class})
public class TransferModuleConfiguration {
    @Lazy
    @Bean
    TransferProtection transferProtection(Environment env) {
        return TransferProtection.load(env);
    }
}
