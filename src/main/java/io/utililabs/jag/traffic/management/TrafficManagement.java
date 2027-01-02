package io.utililabs.jag.traffic.management;

import io.utililabs.jag.adapter.*;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.oauth.ClientDocument;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.PolicyManagement;
import io.utililabs.jag.shared.*;
import io.utililabs.jag.traffic.TrafficDocument;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 설정 종류별 저장 권한은 공통 처리하고 선택 목록은 권한과 방향을 확인한 운영본으로 한정한다. */
public final class TrafficManagement extends PolicyManagement<@NonNull TrafficDocument> {
    private final GroupManagement groups;

    /** 같은 메뉴에서 그룹과 정책의 변경 번호·식별자를 별도로 확인한다. */
    public TrafficManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                             ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        super(TrafficDocument.POLICY,"호출량 정책",guard,authority,batch,submission,audit);
        groups=new GroupManagement(submission,audit);
    }

    private final class GroupManagement extends PolicyManagement<@NonNull TrafficDocument> {
        GroupManagement(ConfigurationBatch.Submission submission,AdministrationAudit audit) {
            super(TrafficDocument.GROUP,"공유 용량 그룹",TrafficManagement.this.guard,TrafficManagement.this.authority,
                    TrafficManagement.this.batch,submission,audit);
        }
    }

    /** 요청에서 설정 형식이나 임의의 메뉴명을 받지 않는다. */
    public enum Kind { POLICY, GROUP }

    /** 등록과 수정 시 검증한 설정의 종류를 선택한다. */
    public PolicyManagement<@NonNull TrafficDocument> handler(Kind kind) {
        return kind==Kind.GROUP?groups:this;
    }

    /** 운영 사용량·허가·연결 자원을 쓰지 않고 현재 권한으로 검증한 입력의 순간 한도만 계산한다. */
    public TrafficSample.Result sample(ConfigurationChange<@NonNull TrafficDocument> change,TrafficSample.Input input) {
        if (input==null || input.calls()<1 || input.expectedAllowed()<0 || input.expectedQueued()<0
                || (long)input.expectedAllowed()+input.expectedQueued()>input.calls())
            throw SafeFailure.invalid("calls","호출량과 예상 허가·대기 건수를 확인하세요.");
        ConfigurationCode.require(input.trade());
        ConfigurationCode.require(input.client());
        return guard.readScoped(TrafficDocument.POLICY.menu()+":edit",actor->{
            var evidence=batch.inspectForm(actor,change);
            var current=authority.operating(actor);
            if (current.generation()!=evidence.generation()) throw SafeFailure.conflict();
            var book=current.part(CodeBook.class);
            if (input.calls()>Integer.parseInt(book.name("TRAFFIC_POLICY","SAMPLE_CALLS")))
                throw SafeFailure.invalid("calls","모의 시험의 요청 수 상한을 초과했습니다.");
            var trade=current.find(TradeDocument.TYPE,input.trade()).orElseThrow(SafeFailure::missing);
            var client=current.find(ClientDocument.TYPE,input.client()).orElseThrow(SafeFailure::missing);
            actor.requireObject(trade.type().menu()+":view",trade.id());
            actor.requireObject(client.type().menu()+":view",client.id());
            var policy=change.requiredDocument();
            if (!trade.document().enabled() || !client.document().enabled() || !matches(policy,trade,client))
                throw SafeFailure.invalid("trade","정책 범위에 맞는 사용 중 거래와 Client를 선택하세요.");
            var policies=new ArrayList<TrafficDocument>();
            policies.add(policy);
            if (policy.group()!=null) {
                var group=current.find(TrafficDocument.GROUP,policy.group()).orElseThrow(SafeFailure::conflict);
                actor.requireObject(group.type().menu()+":view",group.id());
                if (!group.document().enabled()) throw SafeFailure.invalid("group","공유 그룹이 사용 중지 상태입니다.");
                policies.add(group.document());
            }
            return TrafficSample.calculate(input,policies,current.generation(),evidence.checks().getFirst().digest());
        });
    }

    private static boolean matches(TrafficDocument policy,ConfigurationItem<@NonNull TradeDocument> trade,
                                   ConfigurationItem<@NonNull ClientDocument> client) {
        return switch (policy.scope()) {
            case GLOBAL,CAPACITY_GROUP -> true;
            case API -> trade.code().equals(policy.target());
            case CLIENT,SUBJECT -> client.code().equals(policy.target());
            case SOURCE -> trade.document().sources().stream().anyMatch(source->source.adapter().equals(policy.target()));
            case ADAPTER -> trade.document().target().adapter().equals(policy.target());
        };
    }

    /** 연결에 필요한 공개 식별자와 표시 이름만 반환한다. */
    public record Option(String code,String name) {}

    /** 임의 문자열로 새 그룹이나 외부 사용자 ID가 생성되지 않도록 등록본에서만 고른다. */
    public List<Option> options(TrafficDocument.Scope scope,String keyword) {
        if (keyword.length()>144) throw SafeFailure.invalid("keyword","검색어를 줄여 주세요.");
        return guard.readScoped(TrafficDocument.POLICY.menu()+":edit",actor->{
            if (scope==TrafficDocument.Scope.GLOBAL) return List.<Option>of();
            var kind=switch (scope) {
                case SOURCE,ADAPTER -> ConfigurationKind.ADAPTER;
                case CLIENT,SUBJECT -> ConfigurationKind.CLIENT;
                case API -> ConfigurationKind.TRADE;
                case CAPACITY_GROUP -> ConfigurationKind.CAPACITY_GROUP;
                case GLOBAL -> throw SafeFailure.invalid("scope","전체 범위에는 대상이 없습니다.");
            };
            var term=keyword.strip().toLowerCase(Locale.ROOT);
            return authority.operating(actor).items().values().stream()
                    .filter(item->item.type().kind()==kind && item.document().enabled()
                            && actor.scope(item.type().menu()+":view").allows(item.id()))
                    .filter(item->!(item.document() instanceof AdapterDocument adapter)
                            || adapter.channels().stream().anyMatch(c->c.enabled() && (scope==TrafficDocument.Scope.SOURCE
                                    ? c instanceof HttpServerChannel : c instanceof HttpClientChannel)))
                    .filter(item->(item.code()+" "+item.document().name()).toLowerCase(Locale.ROOT).contains(term))
                    .sorted(Comparator.comparing(item->item.code())).limit(101)
                    .<Option>map(item->new Option(item.code(),item.document().name())).toList();
        });
    }
}
