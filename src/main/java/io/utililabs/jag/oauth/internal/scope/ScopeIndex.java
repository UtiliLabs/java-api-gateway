package io.utililabs.jag.oauth.internal.scope;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import io.utililabs.jag.oauth.ScopeDocument;
import java.util.*;

/** 인증된 발급 서버와 Scope 원문으로만 찾는다. 이 자료만으로 실제 Client 호출을 승인하지 않는다. */
public record ScopeIndex(Map<String,Set<String>> allowed) {
    /** 외부에서 거래 집합을 수정하지 못하도록 복사한다. */
    public ScopeIndex {
        var copy=new HashMap<String,Set<String>>();
        allowed.forEach((key,values)->copy.put(key,Set.copyOf(values)));
        allowed=Map.copyOf(copy);
    }

    /** 참조가 끊기거나 다른 발급 서버의 Scope이면 해당 후보를 적용하지 않는다. */
    public static final class Compiler implements SnapshotContributor<ScopeIndex> {
        @Override public Class<@NonNull ScopeIndex> part() { return ScopeIndex.class; }

        @Override public ScopeIndex contribute(SnapshotDraft draft) {
            var index=new HashMap<String,Set<String>>();
            var linked=new HashMap<String,Set<String>>();
            var inUse=new HashSet<String>();
            for (var usage:draft.usages(ConfigurationKind.SCOPE)) {
                var user=usage.user();
                var key=usage.link().code();
                inUse.add(key);
                if (!user.document().enabled()) continue;
                if (user.type().kind()==ConfigurationKind.TRADE)
                    linked.computeIfAbsent(key,_ ->new HashSet<>()).add(user.code());
            }
            for (var item:draft.all(ScopeDocument.TYPE)) {
                var scope=item.document();
                var server=draft.find(OAuthPolicyDocument.SERVER,scope.server()).orElse(null);
                if (server==null || !server.id().equals(scope.serverId()) || !server.document().enabled()
                        || !item.code().equals(ScopeReference.key(scope.serverId(),scope.scope()))) {
                    draft.reject(item,"Scope와 발급 서버의 식별자 또는 사용 상태를 확인하세요.");
                    continue;
                }
                if (!scope.enabled() && inUse.contains(item.code()))
                    draft.reject(item,"사용 중인 Scope의 참조를 먼저 해제하세요.");
                if (!linked.getOrDefault(item.code(),Set.of()).containsAll(scope.trades()))
                    draft.reject(item,"같은 인증 서버와 Scope를 참조하는 활성 거래만 연결할 수 있습니다.");
                if (scope.enabled()) index.put(item.code(),Set.copyOf(scope.trades()));
            }
            return new ScopeIndex(index);
        }
    }
}
