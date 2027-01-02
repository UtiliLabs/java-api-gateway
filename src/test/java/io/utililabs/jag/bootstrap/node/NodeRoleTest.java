package io.utililabs.jag.bootstrap.node;

import static java.util.Objects.requireNonNull;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

/** 역할을 명시했을 때 다른 포트가 함께 열리거나 필수 모듈이 빠지지 않게 한다. */
class NodeRoleTest {
    @Test
    void explicitRolesReplaceDefaults() {
        var env = new MockEnvironment();
        assertEquals(Set.of(NodeRole.ADMIN, NodeRole.GATEWAY), NodeRole.read(env));
        for (var role : NodeRole.values()) {
            assertEquals(Set.of(role), NodeRole.read(env.withProperty("jag.node.roles", requireNonNull(role.name()))));
        }
        for (var invalid : new String[] {"", "ADMIN,", "ADMIN,ADMIN", "UNKNOWN"}) {
            assertThrows(IllegalArgumentException.class,
                    () -> NodeRole.read(env.withProperty("jag.node.roles", requireNonNull(invalid))));
        }
    }

    @Test
    void enforceDependenciesAndKeepAppliedModules() {
        assertThrows(IllegalArgumentException.class, () -> FeatureModule.resolve("EDI", Set.of()));
        var gateway = FeatureModule.resolve("GATEWAY", Set.of());
        assertTrue(FeatureModule.disabledMenus(gateway).contains("jobs"));
        var active = FeatureModule.resolve("GATEWAY", Set.of(FeatureModule.EDI));
        assertEquals(Set.of(FeatureModule.GATEWAY, FeatureModule.JOB, FeatureModule.FILE, FeatureModule.EDI), active);
        assertFalse(FeatureModule.disabledMenus(active).contains("jobs"));
    }
}
