package io.utililabs.jag.gateway.authorization;

import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.OperatingChoices;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/** 같은 MVCC 시점의 기동 소유권·승인·호출자만 읽는다. 거래 스레드에서는 호출하지 않는다. */
final class TradeAuthorityReader {
    // 같은 시간에 이전·신규 권한과 JDBC 결과가 공존한다. 원문 합계부터 검사해 파싱 후의 힙 여유를 둔다.
    private static final long INPUT_LIMIT = Math.min(32L << 20, Runtime.getRuntime().maxMemory() / 64);
    private final JdbcClient db;
    private final TransactionTemplate read;

    TradeAuthorityReader(JdbcClient db, TransactionTemplate template) {
        this.db = db;
        read = new TransactionTemplate(java.util.Objects.requireNonNull(template.getTransactionManager()));
        read.setReadOnly(true);
        read.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        read.setTimeout(4);
    }

    record Asset(UUID id, String purpose, byte[] der, Instant expiry) {}
    record Caller(UUID object, UUID id, String code, long epoch) {}
    record Permit(UUID client, UUID version, UUID grant, UUID approval, Instant from, Instant until,
                  String channels, String networks, String conditions, String callerChannel) {}
    record Data(long revision, OperatingChoices choices, List<Asset> assets, List<Caller> callers, List<Permit> grants) {}

    Data read(NodeIdentity node, ConfigurationSnapshot snapshot, long knownRevision) {
        return read.execute(_ -> {
            var environment = db.sql("""
                    SELECT n.environment FROM node_instance n JOIN active_release a USING(environment)
                    """ + io.utililabs.jag.configuration.AssignedRelease.JOIN + """
                     WHERE n.node_id=:node AND n.boot_id=:boot AND n.boot_generation=:generation
                       AND n.lease_until>clock_timestamp() AND assigned.snapshot_id=:release
                       AND n.applied_snapshot_id=assigned.snapshot_id AND n.applied_generation=assigned.generation
                    """).param("node", node.id()).param("boot", node.boot()).param("generation", node.generation())
                    .param("release", snapshot.release()).query(String.class).single();
            var choices = OperatingChoices.read(db);
            long revision = db.sql("SELECT version FROM system_setting WHERE setting_key='authority.clients'")
                    .query(Long.class).single();
            if (revision == knownRevision) return new Data(revision, choices, List.of(), List.of(), List.of());
            demandCapacity(environment, snapshot);
            var assets = db.sql("""
                    SELECT p.cert_id,p.purpose,p.public_cert,p.not_after FROM certificate_profile p
                    JOIN config_object o ON o.object_id=p.cert_id
                    JOIN config_reference r ON r.object_id=o.object_id AND r.snapshot_id=:release
                     WHERE o.environment=:env AND o.state='ACTIVE' AND o.object_type='KEY_ASSET'
                       AND p.state='ACTIVE' AND p.purpose IN ('INBOUND_CLIENT_CERT','INBOUND_CLIENT_CA')
                     LIMIT 4097
                    """).param("env", environment).param("release", snapshot.release())
                    .query((r,_) -> new Asset(r.getObject(1,UUID.class), r.getString(2), r.getBytes(3),
                            r.getTimestamp(4).toInstant())).list();
            var callers = db.sql("""
                    SELECT c.object_id,c.client_id,c.client_identifier,c.auth_epoch FROM oauth_client c
                    JOIN config_object o ON o.object_id=c.object_id
                    JOIN config_reference r ON r.object_id=o.object_id AND r.snapshot_id=:release
                     WHERE o.environment=:env AND o.object_type='CLIENT' AND o.state='ACTIVE'
                       AND c.client_identifier=o.object_code AND c.state='ACTIVE'
                     LIMIT 4097
                    """).param("env", environment).param("release", snapshot.release())
                    .query((r,_) -> new Caller(r.getObject(1,UUID.class), r.getObject(2,UUID.class),
                            r.getString(3), r.getLong(4))).list();
            var grants = grants(environment, snapshot.release());
            if (assets.size()>4096 || callers.size()>4096 || grants.size()>16384) {
                throw new IllegalStateException("거래 권한 대조 상한을 초과했습니다.");
            }
            return new Data(revision, choices, assets, callers, grants);
        });
    }

    private void demandCapacity(String environment, ConfigurationSnapshot snapshot) {
        var bytes = db.sql("""
                SELECT COALESCE((SELECT sum(octet_length(p.public_cert))
                                  FROM certificate_profile p JOIN config_reference r ON r.object_id=p.cert_id
                                 WHERE r.snapshot_id=:release AND p.state='ACTIVE'
                                   AND p.purpose IN ('INBOUND_CLIENT_CERT','INBOUND_CLIENT_CA')),0)
                     + COALESCE((SELECT sum(octet_length(CAST(c.allowed_channels AS text))
                                           +octet_length(CAST(c.allowed_cidrs AS text))
                                           +octet_length(CAST(g.conditions AS text)))
                                  FROM api_access_grant g JOIN oauth_client c USING(client_id)
                                  JOIN config_object o ON o.object_id=g.api_id
                                 WHERE o.environment=:env AND g.state='ACTIVE' AND c.state='ACTIVE'
                                   AND g.valid_to>transaction_timestamp()),0)
                """).param("release",snapshot.release()).param("env",environment).query(Long.class).single();
        if (bytes > INPUT_LIMIT) throw new IllegalStateException("거래 권한 적재 메모리 예산을 초과했습니다.");
    }

    // 조건과 신청 원문의 전체 일치가 필요하다. Scope·할당량은 해당 정책 실행기 없이 허용하지 않는다.
    private List<Permit> grants(String environment, UUID release) {
        return db.sql("""
                SELECT g.client_id,r.to_version_id,g.grant_id,g.approval_id,g.valid_from,g.valid_to,
                       c.allowed_channels,c.allowed_cidrs,g.conditions,cv.document#>>'{registration,channel}'
                  FROM api_access_grant g JOIN oauth_client c USING(client_id)
                  JOIN config_object co ON co.object_id=c.object_id
                  JOIN config_reference cr ON cr.object_id=co.object_id AND cr.snapshot_id=:release
                  JOIN config_version cv ON cv.version_id=cr.to_version_id
                  JOIN config_object o ON o.object_id=g.api_id
                  JOIN config_reference r ON r.object_id=o.object_id AND r.snapshot_id=:release
                  JOIN approval_request a ON a.approval_id=g.approval_id
                 WHERE o.environment=:env AND o.object_type='TRADE' AND o.state='ACTIVE'
                   AND g.state='ACTIVE' AND g.valid_to>transaction_timestamp()
                   AND c.state='ACTIVE' AND c.caller_system_code=g.caller_system_code
                   AND co.environment=:env AND co.object_type='CLIENT' AND co.state='ACTIVE'
                   AND (cv.document->>'registration' IS NULL AND c.server_policy_version_id IS NULL
                     OR cr.to_version_id=co.current_version_id AND cv.document#>>'{registration,method}'='TLS_CLIENT_AUTH'
                       AND cv.document#>>'{registration,system}'=c.caller_system_code
                       AND cv.document#>'{registration,networks}'=c.allowed_cidrs
                       AND jsonb_build_array(cv.document#>>'{registration,channel}')=c.allowed_channels)
                   AND g.scopes='[]' AND g.quota_version_id IS NULL
                   AND a.environment=:env AND a.kind='ACCESS' AND a.status IN ('APPROVED','APPLIED')
                   AND a.target_ref=CAST(g.grant_id AS text) AND a.target_version_id=r.to_version_id
                   AND a.validated_at IS NOT NULL AND a.validation_digest IS NOT NULL
                   AND a.digest=sha256(convert_to(CAST(a.requested_payload AS text),'UTF8'))
                   AND a.requested_payload=jsonb_build_object('grantId',g.grant_id,'clientId',c.client_id,
                       'apiId',g.api_id,'apiVersion',r.to_version_id,'callerSystemCode',g.caller_system_code,
                       'validFrom',extract(epoch FROM g.valid_from),'validTo',extract(epoch FROM g.valid_to),
                       'scopes',g.scopes,'conditions',g.conditions,'quotaVersionId',g.quota_version_id)
                   AND octet_length(CAST(c.allowed_channels AS text))+octet_length(CAST(c.allowed_cidrs AS text))
                       +octet_length(CAST(g.conditions AS text))<=16384
                 LIMIT 16385
                """).param("env", environment).param("release", release)
                .query((r,_) -> new Permit(r.getObject(1,UUID.class), r.getObject(2,UUID.class),
                        r.getObject(3,UUID.class), r.getObject(4,UUID.class), r.getTimestamp(5).toInstant(),
                        r.getTimestamp(6).toInstant(), r.getString(7), r.getString(8), r.getString(9), r.getString(10))).list();
    }
}
