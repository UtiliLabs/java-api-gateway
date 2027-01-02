package io.utililabs.jag.policy;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.response.*;
import io.utililabs.jag.policy.response.ResponseDocument.*;
import java.util.*;

/** 설정 준비 중에만 색인을 작성한다. 요청마다 전체 정책을 검색하거나 공통 매핑을 거래 수만큼 복사하지 않는다. */
public final class ResponsePlans {
    private record ScopeKey(Scope scope,String trade,String adapter,String channel) {}
    private record MessageKey(String internal,String language) {}

    /** 원본 상태로 선택한 한 행과 그 행이 참조한 같은 세대의 자원이다. */
    public record Match(UUID version,Mapping mapping,ErrorMessageDocument.Renderer renderer,
                        String language,AssignmentPlans.Bound headers) {
        /** 대상 응답에 적용할 최종 HTTP 상태다. */
        public int status() { return mapping.status(); }
        /** 거래 오류를 식별하는 내부 코드다. */
        public String internal() { return mapping.internal(); }
        /** 오류 본문이 설정되지 않으면 원래 응답을 유지한다. */
        public boolean replacesBody() { return renderer!=null; }
        /** 정책이 지정한 오류 응답을 렌더링한다. 교체 정책이 있을 때만 호출한다. */
        public byte[] render(String tid) { return Objects.requireNonNull(renderer).render(tid); }
        /** 헤더 값 설정기의 세부 구현을 실행 엔진에 전달하지 않는다. */
        public Map<String,List<String>> apply(Map<String,List<String>> input,String tid,String gid,String uid,long limit) {
            if (headers==null) return input;
            var ids=new io.utililabs.jag.policy.assignment.AssignmentPlan.Identifiers(tid,gid,uid);
            return headers.applyHeaders(input,ids,limit);
        }
    }

    private record Group(Map<Integer,Match> target,Map<String,Match> gateway) {}

    /** 적용 우선순위를 미리 계산한다. 매핑의 빈 필드를 하위 정책으로 덮어쓰지 않는다. */
    public static final class Bound {
        /** 매핑 없는 기존 거래의 기본 동작은 원본 전달이다. */
        public static final Bound EMPTY=new Bound(List.of());
        private final List<Group> groups;
        private Bound(List<Group> groups) { this.groups=List.copyOf(groups); }

        /** 실제 대상 응답과 일치하는 규칙이 없으면 null이다. */
        public Match target(int status) {
            for (var group:groups) {
                var match=group.target().get(status);
                if (match!=null) return match;
            }
            return null;
        }

        /** 게이트웨이 오류는 서버가 결정한 상태를 바꾸지 않는다. */
        public Match gateway(String code,int status) {
            if (code==null) return null;
            for (var group:groups) {
                var match=group.gateway().get(code);
                if (match!=null) return match.mapping().status()==status?match:null;
            }
            return null;
        }
    }

    private static final ScopeKey SYSTEM=new ScopeKey(Scope.SYSTEM,null,null,null);
    private final Map<ScopeKey,Group> groups;

    /** 동일 범위의 원본 중복, 참조 방향 및 사용 여부를 승인과 기동에서 함께 검사한다. */
    public ResponsePlans(SnapshotDraft draft) {
        var messages=new HashMap<String,ErrorMessageDocument.Renderer>();
        var seen=new HashSet<MessageKey>();
        for (var item:draft.all(ResponseSetting.MESSAGE)) {
            if (!(item.document() instanceof ErrorMessageDocument message)) {
                draft.reject(item,"오류 메시지 저장 유형을 확인하세요.");
                continue;
            }
            if (!draft.part(CodeBook.class).codes("LANGUAGE").contains(message.language()))
                draft.reject(item,"등록된 사용 언어를 선택하세요.");
            if (!seen.add(new MessageKey(message.internal(),message.language())))
                draft.reject(item,"동일한 내부 코드와 언어의 오류 메시지가 있습니다.");
            if (message.enabled()) messages.put(item.code(),message.compile());
        }
        var targets=new HashMap<ScopeKey,Map<Integer,Match>>();
        var gateway=new HashMap<ScopeKey,Map<String,Match>>();
        for (var item:draft.all(ResponseSetting.CODE)) {
            if (!(item.document() instanceof ResponseDocument doc)) {
                draft.reject(item,"응답 정책 저장 유형을 확인하세요.");
                continue;
            }
            if (!doc.enabled()) continue;
            try {
                verifyScope(draft,doc);
                var key=new ScopeKey(doc.scope(),doc.trade(),doc.adapter(),doc.channel());
                var byStatus=targets.computeIfAbsent(key,_ -> new HashMap<>());
                var byError=gateway.computeIfAbsent(key,_ -> new HashMap<>());
                for (var row:doc.mappings()) {
                    var match=bind(draft,item.version(),row,messages);
                    var old=row.stage()==Stage.TARGET?byStatus.putIfAbsent(Integer.valueOf(row.original()),match)
                            :byError.putIfAbsent(row.original(),match);
                    if (old!=null) throw new IllegalArgumentException("다른 응답 정책이 같은 범위의 원본 코드를 사용합니다.");
                }
            } catch (IllegalArgumentException invalid) {
                draft.reject(item,invalid.getMessage());
            }
        }
        var result=new HashMap<ScopeKey,Group>();
        targets.forEach((key,values)->result.put(key,new Group(Map.copyOf(values),Map.copyOf(gateway.get(key)))));
        groups=Map.copyOf(result);
    }

    private static Match bind(SnapshotDraft draft,UUID version,Mapping row,Map<String,ErrorMessageDocument.Renderer> messages) {
        String language=null;
        ErrorMessageDocument.Renderer renderer=null;
        AssignmentPlans.Bound headers=null;
        if (row.messageId()!=null) {
            var item=draft.find(ResponseSetting.MESSAGE,row.messageId()).orElseThrow(ResponsePlans::invalid);
            if (!(item.document() instanceof ErrorMessageDocument msg)) throw invalid();
            renderer=messages.get(row.messageId());
            if (renderer==null || msg.status()!=row.status() || !msg.internal().equals(row.internal())) throw invalid();
            String tag=draft.part(CodeBook.class).name("LANGUAGE",msg.language());
            try {
                language=new Locale.Builder().setLanguageTag(tag).build().toLanguageTag();
            } catch (IllformedLocaleException invalid) {
                throw new IllegalArgumentException("오류 메시지의 언어 표기를 확인하세요.");
            }
        }
        if (row.headerPolicy()!=null) {
            var doc=draft.find(AssignmentDocument.TYPE,row.headerPolicy()).orElseThrow(ResponsePlans::invalid).document();
            headers=draft.part(AssignmentPlans.Compiled.class).plans().get(row.headerPolicy());
            if (headers==null || headers.needsBody() || doc.direction()!=ValueItemDocument.Direction.RESPONSE) throw invalid();
        }
        return new Match(version,row,renderer,language,headers);
    }

    private static void verifyScope(SnapshotDraft draft,ResponseDocument doc) {
        if (doc.trade()!=null) {
            var trade=ConfigurationTopology.trade(draft.find(ConfigurationKind.TRADE,doc.trade()).orElseThrow(ResponsePlans::invalid));
            if (doc.scope()==Scope.TGT && (!trade.target().adapter().equals(doc.adapter())
                    || !trade.target().channel().equals(doc.channel()))) throw invalid();
        }
        if (doc.adapter()!=null) {
            var adapter=ConfigurationTopology.adapter(draft.find(ConfigurationKind.ADAPTER,doc.adapter()).orElseThrow(ResponsePlans::invalid));
            if (adapter.channelStream().noneMatch(channel->channel instanceof ConfigurationTopology.HttpSender
                    && (doc.channel()==null || doc.channel().equals(channel.key())))) throw invalid();
        }
    }

    /** 선택한 통신 설정의 매핑만 거래·Adapter·시스템 순으로 결합한다. */
    public Bound forTrade(String code,ConfigurationTopology.Link target) {
        if (groups.isEmpty()) return Bound.EMPTY;
        var result=new ArrayList<Group>();
        for (var key:List.<ScopeKey>of(new ScopeKey(Scope.TGT,code,target.adapter(),target.channel()),
                new ScopeKey(Scope.API,code,null,null),new ScopeKey(Scope.ADAPTER,null,target.adapter(),null),SYSTEM)) {
            var group=groups.get(key);
            if (group!=null) result.add(group);
        }
        return new Bound(result);
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("응답 정책의 거래·송신 설정, 오류 메시지 상태·코드, 응답 헤더 정책을 확인하세요.");
    }
}
