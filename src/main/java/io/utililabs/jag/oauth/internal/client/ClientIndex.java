package io.utililabs.jag.oauth.internal.client;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.oauth.*;
import java.util.*;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.*;

/** 활성 서버와 발급 정책의 버전을 고정한다. 이 색인에는 자격 증명이나 거래별 허용 판정이 없다. */
public record ClientIndex(Map<UUID,Binding> registrations,Map<String,IssuerClients> issuers) {
    /** 하나의 적용 세대에서 해석한 발급 참조다. */
    public record Binding(UUID serverVersion, UUID accessVersion) {}

    /** 동기화 이후 이전 세대의 설정이 바뀌지 않도록 복사한다. */
    public ClientIndex { registrations=Map.copyOf(registrations); issuers=Map.copyOf(issuers); }

    /** Client가 저장된 뒤 서버의 기본 정책이나 Scope만 변경되어도 참조 조합을 다시 확인한다. */
    public static final class Compiler implements SnapshotContributor<ClientIndex> {
        @Override public Class<@NonNull ClientIndex> part() { return ClientIndex.class; }

        @Override public ClientIndex contribute(SnapshotDraft draft) {
            var index=new HashMap<UUID,Binding>();
            var clients=new HashMap<String,Map<String,RegisteredClient>>();
            for (var item:draft.all(ClientDocument.TYPE)) {
                var doc=item.document();
                var profile=doc.registration();
                if (profile==null) continue;
                var binding=resolve(draft,item,profile,clients);
                if (doc.enabled() && binding!=null) index.put(item.id(),binding);
            }
            var issuers=new HashMap<String,IssuerClients>();
            clients.forEach((issuer,entries)->issuers.put(issuer,new IssuerClients(entries)));
            return new ClientIndex(index,issuers);
        }

        private static Binding resolve(SnapshotDraft draft,ConfigurationItem<ClientDocument> item,ClientRegistration profile,
                                       Map<String,Map<String,RegisteredClient>> clients) {
            var server=draft.find(SERVER,profile.server()).orElse(null);
            if (server==null || !server.id().equals(profile.serverId()) || !server.document().enabled()
                    || server.document().server()==null || !server.document().server().grants().containsAll(profile.grants())) {
                draft.reject(item,"인증 서버와 허용 Grant를 확인하세요.");
                return null;
            }
            var issuer=server.document().server();
            var policy=draft.find(TOKEN,Objects.requireNonNullElse(profile.accessPolicy(),issuer.defaultPolicy())).orElse(null);
            if (policy==null || !policy.document().enabled() || policy.document().access()==null) {
                draft.reject(item,"활성 Access 정책을 선택하세요.");
                return null;
            }
            var access=policy.document().access();
            if (!compatible(draft,issuer,access,profile)) {
                draft.reject(item,"Access 정책의 Audience와 갱신 허용 여부, 발급 서버의 서명 키와 알고리즘을 확인하세요.");
                return null;
            }
            if (!certificatesAvailable(draft,item.document())) {
                draft.reject(item,"활성 호출자 인증서만 선택할 수 있습니다.");
                return null;
            }
            if (item.document().enabled()) {
                try {
                    var client=IssuerClients.compile(item,access);
                    clients.computeIfAbsent(issuer.issuer(),_->new HashMap<>()).put(item.code(),client);
                } catch (IllegalArgumentException invalid) {
                    draft.reject(item,"Client 코드·Scope와 Redirect URI가 발급 규격에 맞지 않습니다.");
                    return null;
                }
            }
            return new Binding(server.version(),policy.version());
        }

        private static boolean compatible(SnapshotDraft draft,Server issuer,Access access,ClientRegistration profile) {
            if (!access.audiences().containsAll(profile.audiences())) return false;
            if (profile.grants().contains(Grant.REFRESH_TOKEN) && access.refresh()==null) return false;
            if (access.format()!=Format.JWT) return true;
            // 별도 정책으로 바꾸더라도 발급 서버의 서명 알고리즘을 바꿀 수 없다.
            return issuer.signingKey()!=null && draft.find(TOKEN,issuer.defaultPolicy())
                    .map(item->item.document().access())
                    .filter(defaults->defaults.algorithm()==access.algorithm()).isPresent();
        }

        private static boolean certificatesAvailable(SnapshotDraft draft,ClientDocument document) {
            return document.certificates().stream().allMatch(code->draft.find(CertificateDocument.TYPE,code)
                    .filter(asset->asset.document().enabled() && asset.document().issuer()!=null).isPresent());
        }
    }
}
