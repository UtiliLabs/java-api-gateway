package io.utililabs.jag.oauth;

import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ScopeReference;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 인증 서버마다 독립된 코드 공간과 최초 연결의 빈 허용 집합을 확인한다. */
class ScopeDocumentTest {
    private final UUID server=UUID.randomUUID();

    @Test
    void emptyScopeReferencesIssuerOnly() {
        var doc=new ScopeDocument(server,"ATH-01","x","조회",null,true,List.of());
        assertTrue(doc.trades().isEmpty());
        assertEquals(ConfigurationKind.AUTH_SERVER,doc.links().getFirst().kind());
        assertEquals(1,doc.links().size());
        assertEquals(ScopeReference.key(server,"x"),doc.reference().link().code());
    }

    @Test
    void matchingIsExactForIssuerAndToken() {
        var key=ScopeReference.key(server,"orders:read");
        assertNotEquals(key,ScopeReference.key(server,"orders:READ"));
        assertNotEquals(key,ScopeReference.key(UUID.randomUUID(),"orders:read"));
        assertEquals(97,ScopeReference.key(server,"a".repeat(64)).length());
        assertThrows(IllegalArgumentException.class,()->ScopeReference.key(server,"a".repeat(65)));
        assertThrows(IllegalArgumentException.class,()->ScopeReference.key(server,"read write"));
        assertThrows(IllegalArgumentException.class,()->new ScopeDocument(server,"ATH-01","x","조회",null,true,
                List.of("TRX-01","TRX-01")));
    }
}
