package io.utililabs.jag.oauth;

import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationLink;
import io.utililabs.jag.configuration.ConfigurationType;
import java.util.List;

/** 업무 호출자의 승인 버전이다. 인증서 교체 기간에는 같은 호출자에 여러 공개 인증서를 연결한다. */
public record ClientDocument(String name, boolean enabled, List<String> certificates) implements ConfigurationDocument {
    /** 관리와 게이트웨이가 같은 승인 문서를 해석한다. */
    public static final ConfigurationType<ClientDocument> TYPE =
            new ConfigurationType<>(ConfigurationKind.CLIENT, "clients", ClientDocument.class, 1, false, true);

    /** 인증서가 없는 Client에는 인증서 방식의 권한이 생기지 않는다. */
    public ClientDocument {
        certificates = List.copyOf(certificates);
        if (name.isBlank() || certificates.size() > 32 || certificates.stream().anyMatch(String::isBlank)
                || certificates.stream().distinct().count() != certificates.size()) {
            throw new IllegalArgumentException("Client 이름과 중복되지 않는 인증서 목록을 확인하세요.");
        }
    }

    /** 인증서별 자산 참조를 저장하므로 사용 중인 자산을 삭제할 수 없다. */
    @Override
    public List<ConfigurationLink> links() {
        return certificates.stream().map(code -> new ConfigurationLink("CLIENT_CERT", code,
                ConfigurationKind.KEY_ASSET, code, null)).toList();
    }
}
