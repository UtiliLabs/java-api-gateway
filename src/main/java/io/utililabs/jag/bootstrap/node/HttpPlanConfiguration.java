package io.utililabs.jag.bootstrap.node;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.policy.GidOrderDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.CodeGroupBinding;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.NodeSettings;
import io.utililabs.jag.gateway.HttpRoutePlans;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.oauth.ClientDocument;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 관리 전용 인스턴스에서도 거래 저장 전에 같은 문서를 검증한다. 소켓·풀·처리 스레드는 만들지 않는다. */
@Configuration(proxyBeanMethods = false)
@org.springframework.context.annotation.Import(io.utililabs.jag.oauth.PolicyConfiguration.class)
class HttpPlanConfiguration {
    @Bean
    ConfigurationType<@NonNull GidOrderDocument> gidOrderType() { return GidOrderDocument.TYPE; }

    @Bean
    ConfigurationType<@NonNull ValueItemDocument> valueItemType() {
        return ValueItemDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull AdapterDocument> adapterDocumentType() {
        return AdapterDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull TradeDocument> tradeDocumentType() {
        return TradeDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull ClientDocument> clientDocumentType() {
        return ClientDocument.TYPE;
    }

    @Bean
    ConfigurationType<@NonNull CertificateDocument> certificateDocumentType() {
        return CertificateDocument.TYPE;
    }

    @Bean
    CodeGroupBinding valueItemTypeCodes() {
        return CodeGroupBinding.of("VALUE_TYPE", ValueItemDocument.ValueType.class);
    }

    @Bean
    CodeGroupBinding valueItemDirection() {
        return CodeGroupBinding.of("VALUE_DIRECTION", ValueItemDocument.Direction.class);
    }

    @Bean
    CodeGroupBinding valueItemPurpose() {
        return CodeGroupBinding.of("VALUE_PURPOSE", ValueItemDocument.Purpose.class);
    }

    @Bean
    CodeGroupBinding valueItemSensitivity() {
        return CodeGroupBinding.of("VALUE_SENSITIVITY", ValueItemDocument.Sensitivity.class);
    }

    @Bean
    CodeGroupBinding httpTransferCodes() {
        return CodeGroupBinding.of("API_TRANSFER", TradeDocument.Transfer.class);
    }

    @Bean
    CodeGroupBinding targetBalanceCodes() {
        return CodeGroupBinding.of("TARGET_BALANCE", HttpClientChannel.Balance.class);
    }

    @Bean
    HttpRoutePlans httpRoutePlans(NodeSettings node) {
        return new HttpRoutePlans(node);
    }
}
