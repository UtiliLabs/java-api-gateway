package io.utililabs.jag.gateway.authorization;

import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.keymaterial.InboundCertificate;
import io.utililabs.jag.oauth.ClientDocument;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.UUID;
import org.slf4j.LoggerFactory;

/** 활성 인증서 지문이 여러 Client에 걸치면 먼저 조회한 Client도 포함해 거절한다. */
final class CertificateIndex {
    record Identity(TradeAuthorityReader.Caller client, InboundCertificate certificate) {}
    private CertificateIndex() {}

    static Map<String, Identity> build(ConfigurationSnapshot snapshot, TradeAuthorityReader.Data data, Instant now) {
        var assets = new HashMap<UUID, TradeAuthorityReader.Asset>();
        for (var asset : data.assets()) assets.put(asset.id(), asset);
        var callers = new HashMap<UUID,TradeAuthorityReader.Caller>();
        for (var caller : data.callers()) callers.put(caller.object(), caller);
        var verified = new HashMap<String, Identity>();
        var duplicates = new HashSet<String>();
        var owners = new HashMap<String, UUID>();
        var cache = new HashMap<UUID, InboundCertificate>();
        int failures = 0;
        for (var item : snapshot.all(ClientDocument.TYPE)) {
            // OAuth Client의 토큰 발급용 인증서로 업무 거래의 인증서 전용 권한을 획득할 수 없다.
            if (item.document().registration()!=null) continue;
            var client = callers.get(item.id());
            for (var code : item.document().certificates()) {
                var leaf = snapshot.find(CertificateDocument.TYPE, code).orElse(null);
                if (leaf == null || !leaf.document().enabled() || leaf.document().issuer() == null) continue;
                var ca = snapshot.find(CertificateDocument.TYPE, leaf.document().issuer()).orElse(null);
                if (ca == null || !ca.document().enabled() || ca.document().crlBase64() == null) continue;
                var cert = assets.get(leaf.id());
                var issuer = assets.get(ca.id());
                if (cert == null || issuer == null || !"INBOUND_CLIENT_CERT".equals(cert.purpose())
                        || !"INBOUND_CLIENT_CA".equals(issuer.purpose())) continue;
                try {
                    var proof = cache.get(leaf.id());
                    if (proof == null) {
                        Instant end = ca.document().policyEnd();
                        if (cert.expiry().isBefore(end)) end = cert.expiry();
                        if (issuer.expiry().isBefore(end)) end = issuer.expiry();
                        proof = InboundCertificate.verify(cert.der(), issuer.der(),
                                Base64.getDecoder().decode(ca.document().crlBase64()), now, end);
                        cache.put(leaf.id(), proof);
                    }
                    var previous = owners.putIfAbsent(proof.fingerprint(), item.id());
                    if (previous != null && !previous.equals(item.id())) duplicates.add(proof.fingerprint());
                    if (client != null && client.code().equals(item.code()) && item.document().enabled()) {
                        verified.put(proof.fingerprint(), new Identity(client, proof));
                    }
                } catch (GeneralSecurityException | IllegalArgumentException invalid) {
                    failures++;
                }
            }
        }
        duplicates.forEach(verified::remove);
        if (failures != 0 || !duplicates.isEmpty()) {
            LoggerFactory.getLogger(CertificateIndex.class).warn("호출자 인증서 검증 실패 {}건, 중복 지문 {}건을 제외했습니다.",
                    failures, duplicates.size());
        }
        return Map.copyOf(verified);
    }
}
