package io.utililabs.jag.admin.rbac;

import io.utililabs.jag.configuration.PostgresInstallation;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.sql.SQLException;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 실제 권한 표에서 대상별 승인을 전체 권한으로 쓰거나 대상별 거부를 무시하지 않는지 확인한다. */
class AdminAccessQueryTest {
    /** 실제 신규 설치의 메뉴와 버튼을 확인한다. 권한 이름으로 역할을 추정하지 않는다. */
    @Test
    void installationSeparatesMonitoringAuthoringAndOperations() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false,false,() -> {});
            var db = pg.owner();
            var access = new AdminAccessQuery(db,"TEST",Set.of());
            java.util.function.Function<String,Set<String>> keys = code -> access.grantedBy(
                    db.sql("SELECT role_id FROM admin_role WHERE environment='TEST' AND role_code=:code AND built_in")
                            .param("code",code).query(UUID.class).single());
            assertEquals(Set.of("dashboard:view","transaction-logs:view"),keys.apply("VIEWER"));
            var developer = keys.apply("DEV");
            assertEquals(9,developer.stream().filter(key -> key.endsWith(":view")).count());
            assertEquals(Set.of("apis:edit","apis:request","apis:delete-draft","api-requests:edit"),
                    developer.stream().filter(key -> !key.endsWith(":view")).collect(java.util.stream.Collectors.toSet()));
            assertTrue(developer.containsAll(Set.of("value-extraction:view","value-validation:view",
                    "response-mapping:view","apis:view","api-requests:view")));
            assertFalse(developer.contains("value-assignment:view"));
            var operations = keys.apply("OPS");
            assertTrue(operations.containsAll(Set.of("apis:assign","value-assignment:view")));
            assertTrue(operations.containsAll(Set.of("adapters:edit","adapters:operate","apis:approve",
                    "apis:sync","instances:resync","calendars:import","log-settings:edit","config-transfer:edit")));
            assertTrue(java.util.Collections.disjoint(operations,Set.of("instances:operate","role-groups:grant",
                    "admin-accounts:grant","transaction-logs:sensitive","clients:unblock")));
            assertEquals(Set.copyOf(db.sql("SELECT action_code FROM admin_menu_action").query(String.class).list()),
                    keys.apply("ADMIN"));
        }
    }

    @Test
    void limitedGrantsCannotAuthorizeUnrestrictedDisclosure() throws SQLException {
        try (var database = new PostgresInstallation()) {
            database.install(false, false, () -> {});
            var db = database.owner();
            var user = db.sql("SELECT user_id FROM admin_user WHERE login_id = 'admin'").query(UUID.class).single();
            var query = new AdminAccessQuery(db, "TEST", Set.of());
            var extraction=query.objectScopes(user);
            for (var action:java.util.List.of("view","edit","status","request","approve","sync","export","import"))
                assertTrue(extraction.get("value-extraction:"+action).all(),action);
            assertEquals(2,db.sql("""
                    SELECT count(*) FROM admin_menu_action WHERE action_code IN ('value-extraction:edit','value-extraction:status')
                       AND approval_required AND instant_allowed
                    """).query(Integer.class).single());
            String key = "admin-accounts:sensitive";
            assertTrue(query.usable(user).contains(key));
            db.sql("""
                    INSERT INTO admin_role_permission(role_id, menu_code, action_code, effect, scope_kind, scope_ref)
                    SELECT p.role_id, p.menu_code, p.action_code, 'DENY', 'SYSTEM', 'SAMPLE'
                      FROM admin_role_permission p JOIN admin_user_role ur ON ur.role_id = p.role_id
                     WHERE ur.user_id = :user AND p.action_code = :key AND p.scope_kind = 'ALL'
                    """).param("user", user).param("key", key).update();
            assertFalse(query.usable(user).contains(key));
            assertTrue(query.usable(user).contains("admin-accounts:view"));
            db.sql("DELETE FROM admin_role_permission WHERE action_code = :key AND scope_kind = 'ALL'")
                    .param("key", key).update();
            db.sql("UPDATE admin_role_permission SET effect = 'ALLOW' WHERE action_code = :key AND scope_ref = 'SAMPLE'")
                    .param("key", key).update();
            assertFalse(query.granted(user).contains(key));
        }
    }

    @Test
    void denyingOneTradeDoesNotRemoveOtherDecisionsOrGrantGlobalApproval() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var db = pg.owner();
            var user = db.sql("SELECT user_id FROM admin_user WHERE login_id='admin'").query(UUID.class).single();
            var access = new AdminAccessQuery(db, "TEST", Set.of());
            var excluded = UUID.randomUUID();
            db.sql("""
                    INSERT INTO admin_role_permission(role_id,menu_code,action_code,effect,scope_kind,scope_ref)
                    SELECT p.role_id,p.menu_code,p.action_code,'DENY','OBJECT',:ref
                      FROM admin_role_permission p JOIN admin_user_role ur ON ur.role_id=p.role_id
                     WHERE ur.user_id=:user AND p.action_code='apis:approve' AND p.scope_kind='ALL'
                    """).param("ref",excluded.toString()).param("user",user).update();
            var approval = access.objectScopes(user).get("apis:approve");
            assertFalse(approval.allows(excluded));
            assertTrue(approval.allows(UUID.randomUUID()));
            assertFalse(access.usable(user).contains("apis:approve"));
            assertTrue(access.visible(user).contains("apis:approve"));
        }
    }

    @Test
    void delegatedScopeStaysSeparateFromGeneralEditAndUnrestrictedGrant() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(false, false, () -> {});
            var db = pg.owner();
            var user = db.sql("SELECT user_id FROM admin_user").query(UUID.class).single();
            var access = new AdminAccessQuery(db, "TEST", Set.of());
            var delegated = Set.of("role-groups:grant", "role-groups:scope", "admin-accounts:grant");
            assertTrue(access.granted(user).containsAll(delegated));
            assertEquals(0, db.sql("""
                    SELECT count(*) FROM admin_role_permission p JOIN admin_role r ON r.role_id = p.role_id
                     WHERE r.role_code <> 'ADMIN' AND p.action_code = ANY(:keys)
                    """).param("keys", delegated.toArray(String[]::new)).query(Integer.class).single());
            var actor = new ManagementActor(user, "admin", UUID.randomUUID(), "TEST",
                    access.usable(user), UUID.randomUUID().toString());
            var scopes = new RoleObjectScope(db);
            var target = scopes.search(actor, "OPS", "").getFirst();
            var role = db.sql("SELECT role_id FROM admin_role WHERE role_code = 'OPS'").query(UUID.class).single();
            String view = target.menu() + ":view";
            pg.runtime(_ -> {
                var found = scopes.lock(actor, "OPS", target.id());
                scopes.store(role, found, Set.of(), Set.of(view));
            });
            db.sql("""
                    INSERT INTO admin_user_role(assignment_id, user_id, role_id, scope_type, valid_from)
                    VALUES (gen_random_uuid(), :user, :role, 'ALL', clock_timestamp())
                    """).param("user", user).param("role", role).update();
            assertFalse(access.usable(user).contains(view));
            assertTrue(access.visible(user).contains(view));
            var effective = access.objectScopes(user).get(view);
            assertFalse(effective.allows(target.id()));
            assertTrue(effective.allows(UUID.randomUUID()));
            assertThrows(SafeFailure.class, () -> pg.runtime(_ ->
                    scopes.store(role, target, Set.of("role-groups:grant"), Set.of())));
            assertTrue(scopes.search(actor, "OPS", target.code()).stream()
                    .anyMatch(row -> row.id().equals(target.id()) && row.denies().contains(view)));
        }
    }
}
