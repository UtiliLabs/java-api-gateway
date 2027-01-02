package io.utililabs.jag.gateway.authorization;

import io.utililabs.jag.apicatalog.TradeAccess;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.NodeReadiness;
import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.keymaterial.TestClientCertificates;
import io.utililabs.jag.oauth.ClientDocument;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.simple.JdbcClient;
import static org.junit.jupiter.api.Assertions.*;

/** 실제 PostgreSQL 권위와 JDK 공개 인증서로 거래 허용·회수·단절 후 재연결 경계를 확인한다. */
class CertificateTradeAccessTest {
    private final UUID client = UUID.randomUUID();
    private final UUID version = UUID.randomUUID();
    private final UUID api = UUID.randomUUID();
    private final NodeIdentity node = new NodeIdentity(UUID.randomUUID(), "test1", UUID.randomUUID(), 1);

    @Test
    void certificateAndApprovalAreBothRequired(@TempDir Path directory) throws Exception {
        var keys = TestClientCertificates.issue(directory);
        try (var pg = new PostgresInstallation()) {
            pg.install(true, true, () -> {});
            var db = pg.owner();
            var snapshot = configure(db, keys);
            var readiness = new NodeReadiness();
            readiness.clear(NodeReadiness.CONFIGURATION);
            var auth = new CertificateTradeAccess(() -> snapshot, readiness, db, pg.transactions());
            var src = new TradeDocument.ChannelRef("SRC", "IN");
            var cert = keys.certificate();
            assertEquals(TradeAccess.Decision.UNAVAILABLE, auth.decide(version, src, "192.0.2.1", cert).decision());
            pg.runtime(_ -> auth.observe(node));
            assertEquals(TradeAccess.Decision.UNAUTHENTICATED, auth.decide(version, src, "192.0.2.1", null).decision());
            assertEquals(TradeAccess.Decision.DENIED, auth.decide(version, src, "192.0.2.1", cert).decision());
            approve(db);
            pg.runtime(_ -> auth.observe(node));
            var granted = auth.decide(version, src, "192.0.2.1", cert);
            assertEquals(TradeAccess.Decision.GRANTED, granted.decision());
            assertEquals(client, granted.clientId());
            assertEquals(TradeAccess.Decision.DENIED, auth.decide(version, src, "198.51.100.1", cert).decision());
            pg.runtime(_ -> auth.observe(node));
            assertTrue(granted.current().getAsBoolean());
            readiness.authorityAvailable(false);
            readiness.authorityAvailable(true);
            assertFalse(granted.current().getAsBoolean());
            pg.runtime(_ -> auth.observe(node));
            var renewed = auth.decide(version, src, "192.0.2.1", cert);
            assertTrue(renewed.current().getAsBoolean());
            db.sql("UPDATE oauth_client SET state='BLOCKED', auth_epoch=auth_epoch+1 WHERE client_id=:client")
                    .param("client", client).update();
            pg.runtime(_ -> auth.observe(node));
            assertFalse(renewed.current().getAsBoolean());
            auth.disconnected();
            assertEquals(TradeAccess.Decision.UNAVAILABLE, auth.decide(version, src, "192.0.2.1", cert).decision());
        }
    }

    private ConfigurationSnapshot configure(JdbcClient db, TestClientCertificates keys) {
        var release = db.sql("SELECT snapshot_id FROM active_release WHERE environment='TEST'").query(UUID.class).single();
        db.sql("""
                INSERT INTO node_instance(node_id,node_name,environment,software_version,boot_id,boot_generation,state,
                                          applied_snapshot_id,applied_generation,service_port,lease_until)
                SELECT :node,'test1',environment,'it',:boot,1,'STARTING',snapshot_id,generation,8443,
                       clock_timestamp()+interval '5 minutes' FROM active_release WHERE environment='TEST'
                """).param("node",node.id()).param("boot",node.boot()).update();
        var ca = new ConfigurationItem<>(UUID.randomUUID(), UUID.randomUUID(), 1, CertificateDocument.TYPE, "CA",
                new CertificateDocument("발급자", true, null, Base64.getEncoder().encodeToString(keys.crl()),
                        Instant.now().plusSeconds(300)), null, "test");
        var leaf = new ConfigurationItem<>(UUID.randomUUID(), UUID.randomUUID(), 1, CertificateDocument.TYPE, "LEAF",
                new CertificateDocument("단말", true, "CA", null, null), null, "test");
        var caller = new ConfigurationItem<>(UUID.randomUUID(), UUID.randomUUID(), 1, ClientDocument.TYPE, "CLIENT",
                new ClientDocument("호출자", true, List.of("LEAF")), null, "test");
        for (var item : List.of(ca, leaf, caller)) {
            member(db, release, item.id(), item.version(), item.type().kind().name(), item.code());
        }
        member(db, release, api, version, "TRADE", "TRADE");
        db.sql("""
                INSERT INTO certificate_profile(cert_id,purpose,public_cert,not_after,state)
                VALUES (:ca,'INBOUND_CLIENT_CA',:issuer,now()+interval '1 day','ACTIVE'),
                       (:leaf,'INBOUND_CLIENT_CERT',:cert,now()+interval '1 day','ACTIVE')
                """).param("ca",ca.id()).param("leaf",leaf.id()).param("issuer",keys.ca()).param("cert",keys.leaf()).update();
        db.sql("""
                INSERT INTO oauth_client(client_id,object_id,client_identifier,caller_system_code,client_type,
                                         allowed_channels,allowed_cidrs,state)
                VALUES (:client,:object,'CLIENT','SYSTEM','CONFIDENTIAL',
                        '[{"adapter":"SRC","channel":"IN"}]','["192.0.2.0/24"]','ACTIVE')
                """).param("client",client).param("object",caller.id()).update();
        return new ConfigurationSnapshot(Map.<UUID,ConfigurationItem<?>>of(ca.id(), ca, leaf.id(), leaf, caller.id(), caller), Map.of()).released(release, 1);
    }

    private void member(JdbcClient db, UUID release, UUID id, UUID revision, String kind, String code) {
        db.sql("""
                INSERT INTO config_object(object_id,object_type,object_code,environment,state)
                VALUES (:id,:kind,:code,'TEST','ACTIVE')
                """).param("id",id).param("kind",kind).param("code",code).update();
        db.sql("""
                INSERT INTO config_version(version_id,object_id,revision,kind,schema_version,document,digest,state)
                VALUES (:version,:id,1,:kind,1,'{}',sha256(convert_to('test','UTF8')),'APPROVED')
                """).param("version",revision).param("id",id).param("kind",kind).update();
        db.sql("""
                INSERT INTO config_reference(snapshot_id,object_id,to_version_id,relation_kind,slot)
                VALUES (:release,:id,:version,'ITEM','')
                """).param("release",release).param("id",id).param("version",revision).update();
    }

    private void approve(JdbcClient db) {
        UUID grant = UUID.randomUUID();
        UUID approval = UUID.randomUUID();
        db.sql("""
                INSERT INTO api_access_grant(grant_id,caller_system_code,api_id,client_id,conditions,valid_from,valid_to,state)
                VALUES (:grant,'SYSTEM',:api,:client,
                         '[{"enabled":true,"channel":{"adapter":"SRC","channel":"IN"},"cidrs":["192.0.2.1/32"]}]',
                         now()-interval '1 minute',now()+interval '1 hour','DRAFT')
                """).param("grant",grant).param("api",api).param("client",client).update();
        db.sql("""
                WITH request AS (SELECT jsonb_build_object('grantId',grant_id,'clientId',client_id,'apiId',api_id,
                    'apiVersion',CAST(:version AS uuid),'callerSystemCode',caller_system_code,
                    'validFrom',extract(epoch FROM valid_from),'validTo',extract(epoch FROM valid_to),
                    'scopes',scopes,'conditions',conditions,'quotaVersionId',quota_version_id) AS payload
                    FROM api_access_grant WHERE grant_id=:grant)
                INSERT INTO approval_request(approval_id,kind,environment,actor,target_ref,target_version_id,
                    requested_payload,digest,validation_digest,validated_at,status,approver,request_reason,submitted_at,decided_at)
                SELECT :approval,'ACCESS','TEST',user_id,CAST(:grant AS text),:version,payload,
                       sha256(convert_to(CAST(payload AS text),'UTF8')),sha256(convert_to('test','UTF8')),
                       now(),'APPROVED',user_id,'권한 대조',now(),now() FROM request,admin_user WHERE login_id='admin'
                """).param("version",version).param("grant",grant).param("approval",approval).update();
        db.sql("UPDATE api_access_grant SET state='ACTIVE',approval_id=:approval WHERE grant_id=:grant")
                .param("approval",approval).param("grant",grant).update();
    }
}
