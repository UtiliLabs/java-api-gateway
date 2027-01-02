package io.utililabs.jag.shared;

import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 허용 목록의 경계 주소와 외부 조회를 유발할 수 있는 이름을 확인한다. */
class SourceNetworksTest {
    @Test
    void canonicalNetworkKeepsOnlyPrefixBits() {
        assertEquals("192.0.2.128/25",SourceNetworks.canonical("192.0.2.255/25"));
        assertEquals("192.0.2.1/32",SourceNetworks.canonical("192.0.2.1"));
        assertEquals(SourceNetworks.canonical("2001:db8::/32"),SourceNetworks.canonical("2001:db8::1234/32"));
        assertThrows(IllegalArgumentException.class,()->SourceNetworks.canonical("2001:db8::/129"));
        assertThrows(IllegalArgumentException.class,()->SourceNetworks.canonical("192.0.2.1/"));
    }

    @Test
    void literalAddressesOnly() {
        var policy = new SourceNetworks(List.of("192.0.2.0/25", "2001:db8::/32", "127.0.0.1"));
        assertTrue(policy.allows("192.0.2.127"));
        assertFalse(policy.allows("192.0.2.128"));
        assertTrue(policy.allows("2001:db8::123"));
        assertFalse(policy.allows("2001:db9::1"));
        assertTrue(policy.allows("127.0.0.1"));
        assertFalse(policy.allows("localhost"));
        assertThrows(IllegalArgumentException.class, () -> new SourceNetworks(List.of("localhost")));
        assertThrows(IllegalArgumentException.class, () -> new SourceNetworks(List.of("192.0.2.1/33")));
        assertTrue(new SourceNetworks(List.of()).allows("192.0.2.128"));
    }
}
