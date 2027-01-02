package io.utililabs.jag.keymaterial;

import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.*;

/** 격리된 JDK 키 저장소에서 시험용 CA와 호출자 및 폐기 목록을 만들고 외부 조회 없이 대조한다. */
class InboundCertificateTest {
    @Test
    void signedRevocationAndExpiry(@TempDir Path directory) throws Exception {
        var material = TestClientCertificates.issue(directory);
        var leaf = material.leaf();
        var ca = material.ca();
        var crl = material.crl();
        var certificate = material.certificate();
        var now = Instant.now();
        var end = now.plusSeconds(30);
        var result = InboundCertificate.verify(leaf, ca, crl, now, end);
        assertEquals(InboundCertificate.fingerprint(certificate), result.fingerprint());
        assertTrue(result.valid(now));
        assertFalse(result.valid(end));
        assertFalse(result.valid(result.validFrom().minusSeconds(1)));
        var revoked = material.revoked();
        var later = Instant.now();
        assertThrows(GeneralSecurityException.class,
                () -> InboundCertificate.verify(leaf, ca, revoked, later, later.plusSeconds(30)));
        crl[crl.length - 1] ^= 1;
        assertThrows(GeneralSecurityException.class, () -> InboundCertificate.verify(leaf, ca, crl, now, end));
    }
}
