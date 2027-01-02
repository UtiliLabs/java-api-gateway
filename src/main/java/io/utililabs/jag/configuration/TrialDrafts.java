package io.utililabs.jag.configuration;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.RevisionStore;
import io.utililabs.jag.configuration.revision.VersionState;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** 격리 설치 트랜잭션 안에서만 쓰는 후보 등록기다. 활성 세대와 승인 상태를 변경하지 않는다. */
public final class TrialDrafts {
    private final RevisionStore revisions;
    private final AdministrationAudit audit;
    private final String environment;
    private final String operation = UUID.randomUUID().toString();
    private final Map<Key, ConfigurationItem<?>> saved = new HashMap<>();

    /** 설치 표시와 같은 연결을 요구한다. 운영 설치와 독립 실행은 거절한다. */
    public TrialDrafts(@NonNull DataSource source, DeploymentEnvironment env, Collection<ConfigurationType<?>> types) {
        if (env == null || env == DeploymentEnvironment.PROD || !TransactionSynchronizationManager.hasResource(source)) {
            throw new IllegalStateException("비운영 설치 트랜잭션이 필요합니다.");
        }
        var db = JdbcClient.create(source);
        boolean marked = db.sql("""
                SELECT EXISTS(SELECT 1 FROM system_setting
                    WHERE setting_key='installation.profile' AND safe_value #>> '{}' = 'QUICKSTART')
                """).query(Boolean.class).single();
        if (!marked) throw new IllegalStateException("시험용 설치 표시가 없습니다.");
        environment = env.name();
        revisions = new RevisionStore(db, new DocumentCodec(types));
        audit = new AdministrationAudit(db);
    }

    /** 참조 대상부터 순서대로 저장한다. 기존 설정이나 참조 누락이 있으면 설치 전체를 취소한다. */
    public <T extends ConfigurationDocument> void add(ConfigurationType<T> type, String code, T document) {
        var id = revisions.register(environment, type.kind(), code, null).orElseThrow(
                () -> new IllegalStateException("시험용 설정 ID가 중복됩니다."));
        var item = revisions.append(type, id, code, 1, document, null, VersionState.DRAFT, null);
        for (var link : requireNonNull(document).links()) {
            var target = saved.get(new Key(link.kind(), link.code()));
            if (target == null) throw new IllegalArgumentException("시험용 참조 대상이 없습니다.");
            revisions.link(item.version(), link, target.id(), target.version());
        }
        saved.put(new Key(type.kind(), code), item);
        audit.record(environment, null, operation,
                AuditEntry.of(AuditAction.SETUP, type.menu(), id, code).summary("시험용 설정 초안 등록"));
    }

    private record Key(ConfigurationKind kind, String code) {}
}
