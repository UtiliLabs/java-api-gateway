package io.utililabs.jag.bootstrap.node;

import ch.qos.logback.classic.LoggerContext;
import io.micrometer.context.ContextRegistry;
import io.micrometer.context.ContextSnapshotFactory;
import io.micrometer.context.integration.Slf4jThreadLocalAccessor;
import io.utililabs.jag.configuration.LocalNode;
import io.utililabs.jag.logconfig.TraceFieldConverter;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.TaskDecorator;
import org.springframework.core.task.support.ContextPropagatingTaskDecorator;

/** 노드별 로그 출력과 비동기 거래 추적을 조립한다. 전역 레지스트리에 WAR 참조를 남기지 않는다. */
@Configuration(proxyBeanMethods = false)
public class TraceConfiguration {
    @Bean(destroyMethod = "close")
    AutoCloseable nodeLogBinding(LocalNode node) {
        var context = (LoggerContext) LoggerFactory.getILoggerFactory();
        context.putObject(TraceFieldConverter.NODE, node);
        return () -> {
            if (context.getObject(TraceFieldConverter.NODE) == node) context.removeObject(TraceFieldConverter.NODE);
        };
    }

    @Bean
    TaskDecorator transactionTaskDecorator() {
        // 보안 주체와 요청 객체는 실행 스레드로 넘기지 않는다. 추적에 필요한 키만 복사하고 완료 시 복구한다.
        var registry = new ContextRegistry().registerThreadLocalAccessor(new Slf4jThreadLocalAccessor(
                "TX", "INST", "EXT", "EXEC", "PARENT", "ORIGIN", "REC", "FILE", "traceId"));
        var factory = ContextSnapshotFactory.builder().contextRegistry(registry).clearMissing(true).build();
        return new ContextPropagatingTaskDecorator(factory);
    }
}
