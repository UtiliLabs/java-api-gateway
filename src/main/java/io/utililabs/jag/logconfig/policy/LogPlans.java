package io.utililabs.jag.logconfig.policy;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.logconfig.policy.LogPolicy.Kind;
import io.utililabs.jag.logconfig.policy.LogPolicy.Level;
import io.utililabs.jag.logconfig.policy.LogPolicy.Scope;
import java.util.HashMap;
import java.util.Map;
import org.jspecify.annotations.NonNull;

/** 한 세대의 환경·예외를 색인한다. 요청 처리 중에는 설정 SQL과 정책 목록 순회가 없다. */
public final class LogPlans implements SnapshotContributor<LogPlans.Compiled> {
    /** 노드의 로그 전용 보호 키 준비 여부만 확인한다. 키 원문이나 파일은 이 모듈에서 읽지 않는다. */
    @FunctionalInterface
    public interface Protection {
        /** 지금 설치한 키로 새 상세를 안전하게 기록할 수 있을 때만 참이다. */
        boolean ready();
    }

    private final java.util.Optional<Protection> protection;

    /** 보호 제공자가 없는 환경에서는 암호화 정책 활성화를 거절한다. */
    public LogPlans(java.util.Optional<Protection> protection) { this.protection=protection; }

    /** 관리 입력과 구성 조립에서 같은 키 준비 판정을 사용한다. */
    public boolean keyReady() { return protection.isPresent() && protection.get().ready(); }

    /** 실효값과 해당 값을 결정한 예외 또는 공통 정책을 함께 반환한다. */
    public record Effective<T>(T value,String source) {}

    /** 환경 보호를 적용한 실제 수집 범위와 방향별 기록에 쓸 상한이다. */
    public record Detail(DatabaseCapture capture,int retentionDays,int maxBytes) {}

    /** 설정 종류와 범위가 다른 동일 ID의 대상은 독립적으로 관리한다. */
    private record Target(Kind kind,Scope scope,String id) {}

    /** 저장·기동 때만 조립한 불변 색인이다. */
    public static final class Compiled {
        private final Map<Target,ConfigurationItem<LogPolicy>> rules;

        private Compiled(Map<Target,ConfigurationItem<LogPolicy>> rules) {
            this.rules=Map.copyOf(rules);
        }

        /** 설치된 공통 정책이 없으면 임의로 수집을 허용하지 않는다. */
        public LogPolicy defaults(Kind kind) {
            var item=rules.get(new Target(kind,Scope.ENV,null));
            if (item==null) throw new IllegalStateException("환경 로그 정책을 확인하세요.");
            return item.document();
        }

        /** 거래 예외, 해당 방향의 Adapter 예외, 환경 순으로 찾고 공통 보호를 마지막에 적용한다. */
        public Effective<@NonNull Detail> database(String trade,String adapter) {
            var base=defaults(Kind.DB);
            var item=enabled(Kind.DB,Scope.API,trade);
            if (item==null) item=enabled(Kind.DB,Scope.ADAPTER,adapter);
            var rule=item==null ? null : item.document().override();
            var capture=rule==null ? base.capture() : rule.inherit(base.capture());
            var db=base.database();
            int days=rule==null || rule.retentionDays()==null ? db.retentionDays() : rule.retentionDays();
            int bytes=rule==null || rule.maxBytes()==null ? db.maxBytes() : rule.maxBytes();
            return new Effective<>(new Detail(capture.effective(db.mode()),days,bytes),
                    item==null ? Kind.DB.code() : item.code());
        }

        /** 직접 지정 해제는 상위 범위를 따른다. Adapter와 무관한 기록은 노드부터 해석한다. */
        public Effective<Level> file(String node,String adapter) {
            var item=enabled(Kind.FILE,Scope.ADAPTER,adapter);
            if (item==null) item=enabled(Kind.FILE,Scope.NODE,node);
            if (item!=null) return new Effective<>(item.document().level(),item.code());
            return new Effective<>(defaults(Kind.FILE).level(),Kind.FILE.code());
        }

        private ConfigurationItem<LogPolicy> enabled(Kind kind,Scope scope,String id) {
            if (id==null) return null;
            var item=rules.get(new Target(kind,scope,id));
            if (item==null || !item.document().enabled() || item.document().level()==Level.INHERIT) return null;
            return item;
        }
    }

    @Override public Class<@NonNull Compiled> part() { return Compiled.class; }

    @Override public Compiled contribute(SnapshotDraft draft) {
        var rules=new HashMap<Target,ConfigurationItem<LogPolicy>>();
        for (var item:draft.all(LogPolicy.TYPE)) {
            var policy=item.document();
            if ((policy.scope()==Scope.ENV)!=item.code().equals(policy.kind().code()))
                draft.reject(item,"환경 공통 정책 ID와 적용 범위가 일치하지 않습니다.");
            var key=new Target(policy.kind(),policy.scope(),policy.target());
            if (rules.putIfAbsent(key,item)!=null)
                draft.reject(item,"같은 로그 유형과 대상에 이미 등록된 정책이 있습니다.");
        }
        validateDatabase(draft,rules);
        return new Compiled(rules);
    }

    private void validateDatabase(SnapshotDraft draft,Map<Target,ConfigurationItem<LogPolicy>> rules) {
        var base=rules.get(new Target(Kind.DB,Scope.ENV,null));
        if (base!=null) {
            var common=base.document();
            var days=common.database().historyRetentionDays();
            boolean ready=keyReady();
            for (var item:rules.values()) {
                var rule=item.document().override();
                if (rule!=null && days!=null && rule.retentionDays()!=null && rule.retentionDays()>days)
                    draft.reject(item,"예외 상세 보존은 환경의 최소 거래 이력 보존을 넘을 수 없습니다.");
                if (!ready && item.document().kind()==Kind.DB && item.document().enabled()
                        && requiresProtection(common,rule))
                    draft.reject(item,"로그 암호화 키 준비 상태를 확인하세요.");
            }
        }
    }

    private static boolean requiresProtection(LogPolicy common,DatabaseOverride rule) {
        var config=common.database();
        var encrypted=DatabaseCapture.Mode.ENCRYPTED;
        if (config.requiredMode()==encrypted) return true;
        if (config.mode()==DatabaseCapture.Mode.OFF) return false;
        var capture=rule==null ? common.capture() : rule.inherit(common.capture());
        return capture.requestMode()==encrypted || capture.responseMode()==encrypted;
    }
}
