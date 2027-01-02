package io.utililabs.jag.policy.communication;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.policy.ValueItemDocument;
import io.utililabs.jag.shared.RelayHeaderPolicy;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 저장과 기동이 같은 코드·멱등 키·설정 유형을 해석한다. 대상 연결은 생성하지 않는다. */
public final class CommunicationPlans implements SnapshotContributor<CommunicationPlans.Compiled> {
    /** 송신 인증 소유 모듈에서 같은 세대의 채널과 인증 프로필 결합을 확인한다. */
    @FunctionalInterface
    public interface CallbackAuthority {
        /** 해당 채널에서 백그라운드 전달에 쓸 수 있는 프로필일 때만 허용한다. */
        Set<String> profiles(SnapshotDraft draft,ConfigurationItem<@NonNull AdapterDocument> adapter,HttpClientChannel channel);
    }

    private final List<CallbackAuthority> authorities;

    /** 송신 인증을 지원하지 않는 구성에서는 Callback만 활성화를 거절한다. */
    public CommunicationPlans(List<CallbackAuthority> authorities) { this.authorities=List.copyOf(authorities); }

    /** 통신 설정 키는 동일 Adapter 안에서만 고유하다. */
    public record Channel(UUID adapter,String channel) {}

    /** 승인된 백그라운드 송신용 프로필의 식별자만 보관한다. */
    public record Compiled(Map<UUID,CommunicationPolicy> versions,Map<Channel,Set<String>> profiles) {
        public Compiled {
            versions=Map.copyOf(versions);
            var frozen=new HashMap<Channel,Set<String>>();
            profiles.forEach((key,values)->frozen.put(key,Set.copyOf(values)));
            profiles=Map.copyOf(frozen);
        }
    }
    @Override public Class<@NonNull Compiled> part() { return Compiled.class; }

    @Override public Compiled contribute(SnapshotDraft draft) {
        var versions=new HashMap<UUID,CommunicationPolicy>();
        var profiles=new HashMap<Channel,Set<String>>();
        for (var adapter:draft.all(AdapterDocument.TYPE)) for (var entry:adapter.document().channels()) {
            if (!(entry instanceof HttpClientChannel channel) || !channel.enabled()) continue;
            for (var source:authorities) {
                var names=source.profiles(draft,adapter,channel);
                if (!names.isEmpty()) profiles.computeIfAbsent(new Channel(adapter.id(),channel.key()),_->new TreeSet<>()).addAll(names);
            }
        }
        boolean hasDefault=false;
        for (var kind:CommunicationPolicy.Kind.values()) for (var item:draft.all(kind.type())) {
            var doc=item.document();
            if (doc.typeKey()!=kind) {
                draft.reject(item,"설정 종류와 실제 통신 정책 유형이 다릅니다.");
                continue;
            }
            if (doc instanceof TimeoutPolicy timeout && timeout.systemDefault()) {
                if (hasDefault) draft.reject(item,"시스템 기본 타임아웃은 하나만 지정하세요.");
                hasDefault=true;
            }
            if (!doc.enabled()) continue;
            if (doc instanceof AsyncPolicy async) {
                if (!validKey(draft,async)) draft.reject(item,"활성 요청 헤더 또는 요청 식별 항목을 확인하세요.");
                // 승인된 송신 프로필을 해석하지 못하면 무인증 Callback으로 낮추지 않는다.
                if (async.callback()!=null && !available(draft,profiles,async.callback()))
                    draft.reject(item,"대상 통신 설정의 승인된 송신 인증 프로필을 확인할 수 없습니다.");
            }
            versions.put(item.version(),doc);
        }
        return new Compiled(versions,profiles);
    }

    private static boolean available(SnapshotDraft draft,Map<Channel,Set<String>> profiles,AsyncPolicy.Callback callback) {
        var adapter=draft.find(AdapterDocument.TYPE,callback.adapter()).orElse(null);
        return adapter!=null && profiles.getOrDefault(new Channel(adapter.id(),callback.channel()),Set.of())
                .contains(callback.authentication());
    }

    private static boolean validKey(SnapshotDraft draft,AsyncPolicy policy) {
        String code=policy.idempotencyHeader();
        if (code==null) return draft.find(ValueItemDocument.TYPE,policy.idempotencyItem())
                .map(item->item.document().enabled() && !item.document().secret()
                        && "REQUEST".equals(item.document().direction()) && item.document().purposes().contains("TRACE_ID"))
                .orElse(false);
        var book=draft.part(CodeBook.class);
        if (!book.codes("IDEMPOTENCY_KEY").contains(code)) return false;
        try {
            RelayHeaderPolicy.requireWritable(book.name("IDEMPOTENCY_KEY",code));
            return true;
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }
}
