package io.utililabs.jag.keymaterial;

import java.io.ByteArrayInputStream;
import java.security.*;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.interfaces.*;
import java.security.spec.*;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 설정 검증 시 참조한 서명 자산의 공개 부분만 일괄 조회한다. 개인 키와 외부 저장소 주소는 DB 밖으로 꺼내지 않는다. */
public final class SigningKeyCatalog {
    private final JdbcClient db;

    /** 설정을 검증하는 트랜잭션에서만 사용한다. */
    public SigningKeyCatalog(JdbcClient db) { this.db=db; }

    /** 참조한 승인 객체별로 사용할 수 있는 알고리즘을 돌려준다. 누락·만료·형식 오류는 해당 키를 제외한다. */
    public Map<UUID,String> algorithms(Set<UUID> keys) {
        if (keys.isEmpty()) return Map.of();
        var result=new HashMap<UUID,String>();
        db.sql("""
                SELECT cert_id, public_key, public_cert FROM certificate_profile
                 WHERE cert_id IN (:keys) AND purpose='JWT_SIGN' AND state='ACTIVE'
                   AND (not_after IS NULL OR not_after>clock_timestamp()) AND btrim(kid)<>''
                   AND (octet_length(private_key_enc)>0 OR btrim(external_key_ref)<>'')
                   AND num_nonnulls(public_cert,public_key)=1
                   AND octet_length(coalesce(public_cert,public_key)) BETWEEN 1 AND 65536
                """).param("keys",keys).query((r,_)->{
                    var algorithm=algorithm(r.getBytes(2),r.getBytes(3));
                    if (algorithm!=null) result.put(r.getObject(1,UUID.class),algorithm);
                    return true;
                }).list();
        return Map.copyOf(result);
    }

    /** 인증서는 현재 유효하며 디지털 서명을 허용해야 한다. 공개 키는 JDK 표준 X.509 형식으로만 해석한다. */
    static String algorithm(byte[] encoded,byte[] certificate) {
        try {
            PublicKey key;
            if (certificate!=null) {
                var input=new ByteArrayInputStream(certificate);
                var cert=(X509Certificate)CertificateFactory.getInstance("X.509").generateCertificate(input);
                cert.checkValidity();
                var usage=cert.getKeyUsage();
                if (input.available()!=0 || cert.getBasicConstraints()>=0 || usage!=null && (usage.length==0 || !usage[0])) return null;
                key=cert.getPublicKey();
            } else {
                var spec=new X509EncodedKeySpec(encoded);
                try { key=KeyFactory.getInstance("RSA").generatePublic(spec); }
                catch (InvalidKeySpecException other) { key=KeyFactory.getInstance("EC").generatePublic(spec); }
            }
            if (key instanceof RSAPublicKey rsa && rsa.getModulus().bitLength()>=2048) return "RS256";
            if (key instanceof ECPublicKey ec && isP256(ec.getParams())) return "ES256";
        } catch (GeneralSecurityException invalid) {
            // 손상된 자산의 세부 예외나 원문을 관리 화면에 돌려주지 않는다.
            return null;
        }
        return null;
    }

    private static boolean isP256(ECParameterSpec parameters) throws GeneralSecurityException {
        var reference=AlgorithmParameters.getInstance("EC");
        reference.init(new ECGenParameterSpec("secp256r1"));
        Class<? extends ECParameterSpec> type=ECParameterSpec.class;
        var expected=reference.getParameterSpec(type);
        if (expected==null) return false;
        return expected.getCurve().equals(parameters.getCurve()) && expected.getGenerator().equals(parameters.getGenerator())
                && expected.getOrder().equals(parameters.getOrder()) && expected.getCofactor()==parameters.getCofactor();
    }
}
