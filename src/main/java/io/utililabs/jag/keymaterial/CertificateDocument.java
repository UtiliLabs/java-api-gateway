package io.utililabs.jag.keymaterial;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationLink;
import io.utililabs.jag.configuration.ConfigurationType;
import java.time.Instant;
import java.util.List;

/** 공개 자산의 승인 메타데이터다. CA에만 서명된 전체 폐기 목록과 사용 종료 시각을 저장한다. */
public record CertificateDocument(String name, boolean enabled, String issuer, String crlBase64,
                                  Instant policyEnd) implements ConfigurationDocument {
    /** 자산의 실제 공개 인증서는 동일한 객체 ID의 인증서 저장소에서 읽는다. */
    public static final ConfigurationType<@NonNull CertificateDocument> TYPE =
            new ConfigurationType<>(ConfigurationKind.KEY_ASSET, "keys-certificates", CertificateDocument.class, 1, false, true);

    /** 인증서가 자기 자신의 신뢰 기준점을 지정하거나 잘못된 폐기 자료를 적용하지 않도록 구분한다. */
    public CertificateDocument {
        if (name.isBlank() || issuer != null && issuer.isBlank()
                || (crlBase64 == null) != (policyEnd == null)
                || crlBase64 != null && (issuer != null || crlBase64.isBlank() || crlBase64.length() > 1_048_576)) {
            throw new IllegalArgumentException("발급 기관과 폐기 목록의 적용 범위를 확인하세요.");
        }
    }

    /** 신원으로 쓰는 인증서의 발급 CA도 같은 환경의 적용 집합에 있어야 한다. */
    @Override
    public List<ConfigurationLink> links() {
        return issuer == null ? List.of()
                : List.of(ConfigurationLink.to("CLIENT_ISSUER", ConfigurationKind.KEY_ASSET, issuer));
    }
}
