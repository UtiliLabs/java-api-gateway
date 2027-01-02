package io.utililabs.jag.transaction.journal;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.NodeSettings;
import java.nio.file.Path;
import org.apache.activemq.artemis.api.core.QueueConfiguration;
import org.apache.activemq.artemis.api.core.RoutingType;
import org.apache.activemq.artemis.core.config.Configuration;
import org.apache.activemq.artemis.core.remoting.impl.invm.InVMAcceptorFactory;
import org.apache.activemq.artemis.core.server.JournalType;
import org.apache.activemq.artemis.core.settings.impl.AddressFullMessagePolicy;
import org.apache.activemq.artemis.core.settings.impl.AddressSettings;
import org.springframework.boot.artemis.autoconfigure.ArtemisConfigurationCustomizer;

/** 내장 Artemis 전용의 영속 저널 정책이다. 외부 브로커와 다른 노드의 파일을 사용하지 않는다. */
public final class JournalServerConfig implements ArtemisConfigurationCustomizer {
    /** 정상 적재 대기 주소다. */
    public static final String MAIN = "jag.journal";
    /** 원인 조치 전 재시도할 수 없는 원본을 같은 저장소에 따로 보존한다. */
    public static final String HOLD = "jag.journal.hold";
    /** 저장소가 이 사용률에 도달하면 업무 유입부터 멈추고 진행 중 거래를 마감한다. */
    public static final int DANGER_PERCENT = 85;
    private static final long MEMORY = 64L * 1024 * 1024;
    private final Path directory;

    /** CLI와 기동 점검이 확인한 인스턴스 전용 절대 경로만 사용한다. */
    public JournalServerConfig(NodeSettings node) {
        this(node.directory());
    }

    /** 복구 도구가 확인한 인스턴스 전용 저장소를 같은 브로커 정책으로 연다. */
    public JournalServerConfig(Path directory) {
        this.directory = directory;
    }

    /** 내구성 설정과 수신 주소를 서버가 시작하기 전에 고정한다. 네트워크 acceptor가 있으면 기동을 거절한다. */
    @Override
    public void customize(@NonNull Configuration config) {
        var acceptors = config.getAcceptorConfigurations();
        if (acceptors.size() != 1 || !InVMAcceptorFactory.class.getName().equals(acceptors.iterator().next().getFactoryClassName())) {
            throw new IllegalArgumentException("거래 저널은 프로세스 내부 연결만 허용합니다.");
        }
        config.setJournalLockAcquisitionTimeout(5000L).setJournalDirectory(directory.resolve("journal").toString())
                .setPagingDirectory(directory.resolve("paging").toString())
                .setBindingsDirectory(directory.resolve("bindings").toString())
                .setLargeMessagesDirectory(directory.resolve("large-messages").toString())
                .setPersistenceEnabled(true).setJournalType(JournalType.NIO)
                .setJournalSyncTransactional(true).setJournalSyncNonTransactional(true).setJournalDatasync(true)
                .setJournalBufferTimeout_NIO(500_000).setMaxDiskUsage(Math.min(98, DANGER_PERCENT + 5))
                .setGlobalMaxSize(MEMORY).setThreadPoolMaxSize(8).setScheduledThreadPoolMaxSize(2)
                .setJMXManagementEnabled(false).setPersistDeliveryCountBeforeDelivery(true);
        install(config, MAIN);
        install(config, HOLD);
    }

    private static void install(Configuration config, String name) {
        // 한도에 도달하면 디스크 페이지로 넘긴다. 만료나 최대 재시도로 필수 이력을 버리지 않는다.
        var policy = new AddressSettings().setAddressFullMessagePolicy(AddressFullMessagePolicy.PAGE)
                .setMaxSizeBytes(MEMORY / 2).setMaxDeliveryAttempts(-1)
                .setRedeliveryDelay(1_000).setRedeliveryMultiplier(2).setMaxRedeliveryDelay(60_000)
                .setNoExpiry(true).setAutoDeleteQueues(false).setAutoDeleteAddresses(false)
                .setAutoCreateQueues(false).setAutoCreateAddresses(false);
        config.addAddressSetting(name, policy);
        config.addQueueConfiguration(QueueConfiguration.of(name).setAddress(name)
                .setRoutingType(RoutingType.ANYCAST).setDurable(true).setAutoDelete(false));
    }
}
