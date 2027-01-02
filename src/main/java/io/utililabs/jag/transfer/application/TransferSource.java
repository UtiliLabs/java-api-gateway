package io.utililabs.jag.transfer.application;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.TimeOrderedId;
import io.utililabs.jag.transfer.manifest.TransferPackage;
import io.utililabs.jag.transfer.manifest.TransferPackage.Entry;
import io.utililabs.jag.transfer.manifest.TransferPackage.Key;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import tools.jackson.databind.json.JsonMapper;

/** 현재 환경의 운영 설정에서 명시한 대상과 참조만 찾아낸다. 내부 저장 식별자와 보호 값은 복사하지 않는다. */
final class TransferSource {
    private final ConfigurationAuthority authority;

    TransferSource(ConfigurationAuthority authority) {
        this.authority = authority;
    }

    record Choice(Key key,String name,long revision) {}

    List<Choice> choices(ManagementActor actor,ConfigurationKind kind,String keyword,int maximum) {
        if (keyword.length()>97) throw SafeFailure.invalid("keyword","검색어는 97자 이하로 입력하세요.");
        var text = keyword.toLowerCase(Locale.ROOT).strip();
        return authority.operating(actor).items().values().stream()
                .filter(item -> item.type().kind()==kind && allowed(actor,item))
                .filter(item -> (item.code()+" "+item.document().name()).toLowerCase(Locale.ROOT).contains(text))
                .sorted(Comparator.comparing(element -> element.code())).limit(maximum+1L)
                .<Choice>map(item -> new Choice(new Key(kind,item.code()),item.document().name(),item.revision())).toList();
    }

    private static boolean allowed(ManagementActor actor,ConfigurationItem<?> item) {
        var kind = item.type().kind();
        var menu = item.type().menu();
        return switch (kind) {
            case ADAPTER,TRADE,COMMON_CODE,COMMON_MESSAGE -> item.secret()==null
                    && actor.scope(menu+":view").allows(item.id()) && actor.scope(menu+":export").allows(item.id());
            default -> false;
        };
    }

    TransferPackage prepare(ManagementActor actor, DeploymentEnvironment target,List<TransferPackage.Selection> selected,boolean references) {
        int maximum = TransferLimits.current().items();
        if (selected==null || selected.isEmpty() || selected.size()>maximum
                || selected.stream().anyMatch(java.util.Objects::isNull)
                || selected.stream().map(selection -> selection.key().canonical()).distinct().count()!=selected.size()) {
            throw SafeFailure.invalid("selected","이관할 설정을 중복 없이 1~"+maximum+"개 선택하세요.");
        }
        var snapshot = authority.operating(actor);
        var pending = new ArrayDeque<Key>();
        for (var selection : selected) {
            var key = selection.key();
            var original = snapshot.find(key.kind(),key.code()).filter(v -> allowed(actor,v)).orElseThrow(SafeFailure::missing);
            if (original.revision()!=selection.revision()) throw SafeFailure.conflict();
            pending.add(key);
        }
        var seen = new HashSet<>(pending);
        var entries = new ArrayList<Entry>();
        while (!pending.isEmpty()) {
            var key = pending.remove();
            var item = snapshot.find(key.kind(),key.code()).filter(v -> allowed(actor,v)).orElseThrow(SafeFailure::missing);
            // 등록된 문서만 직렬화한다. 임의 속성이나 암호화 원문이 든 DB 행 전체를 전달하지 않는다.
            entries.add(new Entry(key,item.type().schema(),item.revision(),JsonMapper.shared().valueToTree(item.document())));
            for (var link : item.document().links()) {
                var dependency = snapshot.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
                actor.requireObject(dependency.type().menu()+":view",dependency.id());
                if (!references) continue;
                var next = new Key(link.kind(),link.code());
                if (seen.add(next)) {
                    if (seen.size()>maximum) throw SafeFailure.invalid("selected","참조를 포함해 "+maximum+"개까지 가능합니다.");
                    pending.add(next);
                }
            }
        }
        entries.sort(Comparator.comparing(e -> e.key().canonical()));
        return new TransferPackage(1,TimeOrderedId.next(),DeploymentEnvironment.valueOf(actor.environment()),target,references,entries);
    }

    void checkDownload(ManagementActor actor, TransferPackage data) {
        var snapshot = authority.operating(actor);
        if (!data.source().name().equals(actor.environment())) throw SafeFailure.forbidden();
        for (var entry : data.items()) {
            var key = entry.key();
            var item = snapshot.find(key.kind(),key.code()).filter(v -> allowed(actor,v)).orElseThrow(SafeFailure::missing);
            if (item.revision()!=entry.revision()) throw SafeFailure.conflict();
            for (var ref : item.document().links()) {
                var dependency = snapshot.find(ref.kind(),ref.code()).orElseThrow(SafeFailure::missing);
                actor.requireObject(dependency.type().menu()+":view",dependency.id());
            }
        }
    }
}
