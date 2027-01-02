package io.utililabs.jag.oauth.internal.policy;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import java.util.*;
import io.utililabs.jag.keymaterial.CertificateDocument;
import io.utililabs.jag.keymaterial.SigningKeyCatalog;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.*;

/** 같은 환경에서 issuer로 서버를 하나만 선택한다. 네트워크와 개인 키에 접근하지 않는다. */
public record PolicyIndex(Map<String,String> servers) {
    /** 설정 변경 뒤 작성 중 자료를 외부에서 바꿀 수 없도록 복사한다. */
    public PolicyIndex { servers=Map.copyOf(servers); }

    /** 관리 검증과 인스턴스 적재가 같은 코드·참조 검증을 쓴다. */
    public static final class Compiler implements SnapshotContributor<PolicyIndex> {
        private final SigningKeyCatalog keys;

        /** 설정 확정 전에 공개 자산의 용도와 서명 알고리즘만 확인한다. */
        public Compiler(SigningKeyCatalog keys) { this.keys=keys; }

        /** 활성 구성에서 조회할 색인 타입이다. */
        @Override public Class<@NonNull PolicyIndex> part() { return PolicyIndex.class; }

        /** 비활성 발급 서버는 색인에 올리지 않는다. 키가 승인되지 않은 JWT는 발급 대상으로 사용하지 않는다. */
        @Override public PolicyIndex contribute(SnapshotDraft draft) {
            var book=draft.part(CodeBook.class);
            if (!book.groups().isEmpty()) {
                try { PolicyDefaults.read(book); }
                catch (IllegalArgumentException invalid) {
                    throw new ConfigurationRejected(List.<ConfigurationProblem>of(new ConfigurationProblem(ConfigurationKind.COMMON_CODE,
                            "OAUTH_POLICY_DEFAULT","인증 정책 등록 기본값의 키·초 단위·횟수와 허용 범위를 확인하세요.")));
                }
            }
            var issuers=new HashMap<String,String>();
            var required=new HashSet<UUID>();
            for (var item:draft.all(SERVER)) {
                if (!draft.affected(item) && draft.previous(PolicyIndex.class).isPresent()) continue;
                var server=item.document().server();
                if (server!=null && server.signingKey()!=null)
                    draft.find(CertificateDocument.TYPE,server.signingKey()).filter(k->k.document().enabled())
                            .ifPresent(k->required.add(k.id()));
            }
            var algorithms=keys.algorithms(required);
            var ids=new HashSet<String>();
            for (var type:List.of(TOKEN,SERVER)) {
                for (var item:draft.all(type)) {
                    OAuthPolicyDocument policy=item.document();
                    if (!type.equals(policy.policyType()) || !ids.add(item.code().toUpperCase(Locale.ROOT))) {
                        draft.reject(item,"정책 유형이 다르거나 정책 ID가 중복됩니다.");
                        continue;
                    }
                    if (policy.server()==null) continue;
                    var server=policy.server();
                    var access=draft.find(TOKEN,server.defaultPolicy()).orElse(null);
                    if (access==null || access.document().access()==null || policy.enabled() && !access.document().enabled()) {
                        draft.reject(item,"기본 토큰 정책과 사용 상태를 확인하세요.");
                        continue;
                    }
                    if (server.grants().contains(Grant.REFRESH_TOKEN) && access.document().access().refresh()==null)
                        draft.reject(item,"갱신 Grant를 쓰려면 기본 토큰 정책의 Refresh를 설정하세요.");
                    if (access.document().access().format()==Format.JWT) {
                        var key=server.signingKey()==null?null:draft.find(CertificateDocument.TYPE,server.signingKey()).orElse(null);
                        if ((draft.affected(item) || draft.previous(PolicyIndex.class).isEmpty())
                                && (key==null || !access.document().access().algorithm().name().equals(algorithms.get(key.id()))))
                            draft.reject(item,"발급용 서명 키의 용도·유효기간과 알고리즘을 확인하세요.");
                    } else if (server.signingKey()!=null) draft.reject(item,"Opaque 정책에는 서명 키를 연결할 수 없습니다.");
                    if (policy.enabled() && issuers.putIfAbsent(server.issuer(),item.code())!=null)
                        draft.reject(item,"같은 issuer를 쓰는 인증 서버가 있습니다.");
                }
            }
            return new PolicyIndex(issuers);
        }
    }
}
