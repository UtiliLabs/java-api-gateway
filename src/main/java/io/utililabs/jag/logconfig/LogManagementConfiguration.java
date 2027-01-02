package io.utililabs.jag.logconfig;

import io.utililabs.jag.logconfig.management.*;

import io.utililabs.jag.logconfig.policy.LogPolicy.Kind;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 두 양식은 소유 메뉴와 예외 입력 검사기를 공유한다. */
@Configuration(proxyBeanMethods=false)
@Import({LogExceptionQuery.class,LogExceptionRule.class,LogRetentionPreview.class,LogRetirement.class,LogPolicyService.class,
        io.utililabs.jag.logconfig.management.web.LogPolicyController.class})
public class LogManagementConfiguration {
    @Bean
    LogWorkbookTemplate databaseLogTemplate(LogExceptionQuery query) {
        return new LogWorkbookTemplate(Kind.DB,query);
    }

    @Bean
    LogWorkbookTemplate fileLogTemplate(LogExceptionQuery query) {
        return new LogWorkbookTemplate(Kind.FILE,query);
    }
}
