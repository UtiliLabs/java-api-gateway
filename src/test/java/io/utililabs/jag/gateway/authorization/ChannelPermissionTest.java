package io.utililabs.jag.gateway.authorization;

import io.utililabs.jag.apicatalog.TradeDocument.ChannelRef;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** Client의 전체 범위와 거래별 같은 행의 조건이 동시에 일치하는지 확인한다. */
class ChannelPermissionTest {
    private static final String CHANNELS = """
            [{"adapter":"SRC","channel":"A"},{"adapter":"SRC","channel":"B"}]
            """;
    private static final String RULES = """
            [{"enabled":true,"channel":{"adapter":"SRC","channel":"A"},"cidrs":["192.0.2.0/24"]},
             {"enabled":true,"channel":{"adapter":"SRC","channel":"B"},"cidrs":["198.51.100.0/24"]},
             {"enabled":false,"channel":{"adapter":"SRC","channel":"A"},"cidrs":["198.51.100.0/24"]}]
            """;
    private static final Instant START = Instant.parse("2027-01-01T00:00:00Z");

    private static ChannelPermission compile(String rules) {
        return ChannelPermission.compile(UUID.randomUUID(), UUID.randomUUID(), START, START.plusSeconds(10),
                CHANNELS, "[\"192.0.2.0/25\",\"198.51.100.0/24\"]", rules, null);
    }

    @Test
    void timeAndNetworkBoundaries() {
        var grant = compile(RULES);
        var a = new ChannelRef("SRC", "A");
        assertTrue(grant.permits(a, "192.0.2.1", START));
        assertFalse(grant.permits(a, "192.0.2.128", START));
        assertFalse(grant.permits(a, "198.51.100.1", START));
        assertFalse(grant.permits(a, "192.0.2.1", START.minusNanos(1)));
        assertFalse(grant.permits(a, "192.0.2.1", START.plusSeconds(10)));
        assertFalse(grant.permits(new ChannelRef("OTHER", "A"), "192.0.2.1", START));
        assertTrue(grant.permits(new ChannelRef("SRC", "B"), "198.51.100.1", START));
    }

    @Test
    void registeredChannelAndListenerAreDifferentConditions() {
        var rules=RULES.replace("\"enabled\":","\"callerChannel\":\"WEB\",\"enabled\":")
                .replaceFirst("WEB","APP");
        var grant=ChannelPermission.compile(UUID.randomUUID(),UUID.randomUUID(),START,START.plusSeconds(10),
                "[\"WEB\"]","[\"192.0.2.0/24\",\"198.51.100.0/24\"]",rules,"WEB");
        assertFalse(grant.permits(new ChannelRef("SRC","A"),"192.0.2.1",START));
        assertFalse(grant.permits(new ChannelRef("SRC","A"),"198.51.100.1",START));
        assertTrue(grant.permits(new ChannelRef("SRC","B"),"198.51.100.1",START));
        assertThrows(RuntimeException.class,()->ChannelPermission.compile(UUID.randomUUID(),UUID.randomUUID(),
                START,START.plusSeconds(10),"[\"WEB\"]","[\"192.0.2.0/24\"]",RULES,"WEB"));
    }

    @Test
    void unsupportedConditionCannotBecomeWildcard() {
        assertThrows(RuntimeException.class, () -> compile("[]"));
        assertThrows(RuntimeException.class, () -> compile(RULES.replace("192.0.2.0/24", "invalid")));
        assertThrows(RuntimeException.class, () -> compile(RULES.replace("true", "\"true\"")));
        assertThrows(RuntimeException.class, () -> compile(RULES.replace("true", "true,\"extra\":0")));
        assertThrows(RuntimeException.class, () -> compile(RULES + "[]"));
    }
}
