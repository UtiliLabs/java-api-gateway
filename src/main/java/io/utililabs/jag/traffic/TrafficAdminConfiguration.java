package io.utililabs.jag.traffic;

import io.utililabs.jag.traffic.management.TrafficImportRule;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 호출량 관리 API·양식과 검사기를 소유 모듈 내부에서 조립한다. */
@Configuration(proxyBeanMethods=false)
@Import({
        io.utililabs.jag.traffic.management.TrafficQuery.class,
        io.utililabs.jag.traffic.management.TrafficManagement.class,
        io.utililabs.jag.traffic.management.web.TrafficController.class,
        io.utililabs.jag.traffic.management.TrafficWorkbookTemplate.class})
public class TrafficAdminConfiguration {
    @Bean
    TrafficImportRule trafficPolicyInput() { return new TrafficImportRule(TrafficDocument.POLICY); }

    @Bean
    TrafficImportRule capacityGroupInput() { return new TrafficImportRule(TrafficDocument.GROUP); }
}
