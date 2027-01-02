package io.utililabs.jag.keymaterial;

import java.io.ByteArrayInputStream;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.cert.CertPathValidator;
import java.security.cert.CertificateFactory;
import java.security.cert.PKIXParameters;
import java.security.cert.TrustAnchor;
import java.security.cert.X509CRL;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.util.Date;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;

/** 승인된 발급 CA와 직접 서명한 전체 CRL을 배경에서 검증한다. 거래 중에는 지문과 기한만 대조한다. */
public record InboundCertificate(String fingerprint, Instant validFrom, Instant validUntil) {
    private static final String CLIENT_AUTH = "1.3.6.1.5.5.7.3.2";

    /** 인증서의 실제 DER 바이트만 식별에 쓴다. 주체 이름은 고유 키가 아니다. */
    public static String fingerprint(X509Certificate certificate) throws GeneralSecurityException {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded()));
    }

    /** 등록한 CA가 직접 발급한 단말과 그 CA의 전체 폐기 목록을 확인한다. 실패한 결과는 캐시할 수 없다. */
    public static InboundCertificate verify(byte[] leafDer, byte[] issuerDer, byte[] crlDer,
                                             Instant now, Instant policyEnd) throws GeneralSecurityException {
        var factory = CertificateFactory.getInstance("X.509");
        var leaf = (X509Certificate) factory.generateCertificate(new ByteArrayInputStream(leafDer));
        var issuer = (X509Certificate) factory.generateCertificate(new ByteArrayInputStream(issuerDer));
        var crl = (X509CRL) factory.generateCRL(new ByteArrayInputStream(crlDer));
        if (!java.util.Arrays.equals(leafDer, leaf.getEncoded())
                || !java.util.Arrays.equals(issuerDer, issuer.getEncoded())
                || !java.util.Arrays.equals(crlDer, crl.getEncoded())) {
            throw new GeneralSecurityException("인증서와 폐기 목록은 각각 단일 DER 값이어야 합니다.");
        }
        Date at = Date.from(now);
        issuer.checkValidity(at);
        leaf.checkValidity(at);
        var authority = issuer.getKeyUsage();
        var usage = leaf.getKeyUsage();
        if (issuer.getBasicConstraints() < 0 || leaf.getBasicConstraints() >= 0
                || authority != null && (authority.length < 7 || !authority[5] || !authority[6])
                || usage != null && (usage.length == 0 || !usage[0])
                || leaf.getExtendedKeyUsage() == null || !leaf.getExtendedKeyUsage().contains(CLIENT_AUTH)) {
            throw new GeneralSecurityException("호출자 인증서 또는 발급 CA 용도가 올바르지 않습니다.");
        }
        // CRL 조회 주소를 따라가지 않는다. 서명·적용 범위·시각을 검증한 전체 목록을 반드시 대조한다.
        crl.verify(issuer.getPublicKey());
        if (!crl.getIssuerX500Principal().equals(issuer.getSubjectX500Principal())
                || crl.getExtensionValue("2.5.29.27") != null || crl.getExtensionValue("2.5.29.28") != null
                || crl.hasUnsupportedCriticalExtension() || crl.getThisUpdate().after(at)
                || crl.getNextUpdate() == null || !crl.getNextUpdate().after(at) || crl.isRevoked(leaf)
                || !policyEnd.isAfter(now)) {
            throw new GeneralSecurityException("유효한 전체 폐기 목록으로 신원을 확인할 수 없습니다.");
        }
        var parameters = new PKIXParameters(Set.<TrustAnchor>of(new TrustAnchor(issuer, null)));
        parameters.setDate(at);
        // 폐기 여부는 위의 필수 로컬 검증으로 확정한다. JDK의 별도 외부 조회는 사용하지 않는다.
        parameters.setRevocationEnabled(false);
        CertPathValidator.getInstance("PKIX").validate(factory.generateCertPath(List.of(leaf)), parameters);
        var start = java.util.stream.Stream.of(leaf.getNotBefore(), issuer.getNotBefore(), crl.getThisUpdate())
                .map(value -> value.toInstant()).max(java.util.Comparator.naturalOrder()).orElseThrow();
        var end = java.util.stream.Stream.of(leaf.getNotAfter().toInstant(), issuer.getNotAfter().toInstant(),
                crl.getNextUpdate().toInstant(), policyEnd).min(java.util.Comparator.naturalOrder()).orElseThrow();
        return new InboundCertificate(fingerprint(leaf), start, end);
    }

    /** 갱신과 시계 역행 사이에도 검증한 유효 구간을 벗어나면 거절한다. */
    public boolean valid(Instant now) {
        return !now.isBefore(validFrom) && now.isBefore(validUntil);
    }
}
