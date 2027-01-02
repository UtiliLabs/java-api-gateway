package io.utililabs.jag.oauth.internal.client;

import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.revision.ReleaseStore.Change;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import static org.junit.jupiter.api.Assertions.*;

/** 운영 포인터와 발급 권한을 하나의 PostgreSQL 트랜잭션에서 전환한다. 설치 계정은 자료 준비에만 쓴다. */
class ClientReleaseTest {
    @Test
    void onlyCommittedReleaseProjectsClientAndKeepsBlock() throws Exception {
        try (var pg=new PostgresInstallation()) {
            pg.install(true,true,()->{});
            var owner=pg.owner();
            var policy=version(owner,"ACCESS_POLICY","ACC-01","{}");
            var server=version(owner,"AUTH_SERVER","ATH-01","{\"server\":{\"defaultPolicy\":\"ACC-01\"}}");
            var client=version(owner,"CLIENT","CLI-01","""
                    {"enabled":true,"registration":{"serverId":"%s","system":"ORD","type":"CONFIDENTIAL",
                     "grants":["CLIENT_CREDENTIALS"],"redirects":[],"scopes":["read"],"audiences":["orders"],
                     "channel":"WEB","networks":["192.0.2.0/24"]}}
                    """.formatted(server.object()));
            var changes=List.of(client,server,policy);
            assertThrows(IllegalStateException.class,()->pg.runtime(db->{
                publish(db,changes);
                assertEquals("ACTIVE",state(db,client));
                throw new IllegalStateException("전환 취소");
            }));
            assertEquals(0,owner.sql("SELECT count(*) FROM oauth_client WHERE object_id=:id")
                    .param("id",client.object()).query(Integer.class).single());
            pg.runtime(db->{
                publish(db,changes);
                assertTrue(db.sql("""
                        SELECT server_policy_version_id=:server AND access_policy_version_id=:access
                           AND refresh_policy_version_id IS NULL AND allowed_channels='["WEB"]'::jsonb
                           AND auth_epoch=1 FROM oauth_client WHERE object_id=:id
                        """).param("server",server.version()).param("access",policy.version())
                        .param("id",client.object()).query(Boolean.class).single());
                db.sql("UPDATE oauth_client SET state='BLOCKED',auth_epoch=auth_epoch+1 WHERE object_id=:id")
                        .param("id",client.object()).update();
                publish(db,List.<Change>of(new Change(client.object(),null,"clients")));
                publish(db,List.of(client));
                assertEquals("BLOCKED",state(db,client));
            });
        }
    }

    private static String state(JdbcClient db,Change client) {
        return db.sql("SELECT state FROM oauth_client WHERE object_id=:id")
                .param("id",client.object()).query(String.class).single();
    }

    private static void publish(JdbcClient db,List<Change> changes) {
        var store=new ReleaseStore(db);
        var active=store.lock("TEST");
        var next=store.open("TEST",active.release(),changes);
        store.activate("TEST",active,next.release(),changes);
    }

    private static Change version(JdbcClient db,String kind,String code,String document) {
        var object=UUID.randomUUID();
        var version=UUID.randomUUID();
        db.sql("INSERT INTO config_object(object_id,object_type,object_code,environment,state) VALUES (:id,:kind,:code,'TEST','ACTIVE')")
                .param("id",object).param("kind",kind).param("code",code).update();
        db.sql("""
                INSERT INTO config_version(version_id,object_id,revision,kind,schema_version,document,digest,state)
                VALUES (:v,:id,1,:kind,1,CAST(:doc AS jsonb),sha256(convert_to(:doc,'UTF8')),'APPROVED')
                """).param("v",version).param("id",object).param("kind",kind).param("doc",document).update();
        return new Change(object,version,kind.equals("CLIENT")?"clients":"auth-policies");
    }
}
