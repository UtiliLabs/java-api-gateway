package io.utililabs.jag.logconfig.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.logconfig.policy.*;
import io.utililabs.jag.logconfig.policy.LogPolicy.Kind;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 관리 세션에서만 로그 정책을 읽고 검증한다. 적용 중인 공통값은 최신 편집본과 분리한다. */
public final class LogPolicyService {
    private final ManagementGuard guard;
    private final LogExceptionQuery query;
    private final LogExceptionRule rule;
    private final ConfigurationAuthority authority;
    private final ConfigurationBatch batch;
    private final ConfigurationBatch.Submission submission;
    private final LogPlans plans;
    private final LogRetentionPreview retention;

    /** 유형별 행위 권한과 원본 버전은 저장 직전 같은 트랜잭션에서 재검사한다. */
    public LogPolicyService(ManagementGuard guard,LogExceptionQuery query,LogExceptionRule rule,
                            ConfigurationAuthority authority,ConfigurationBatch batch,
                            ConfigurationBatch.Submission submission,LogPlans plans,LogRetentionPreview retention) {
        this.retention=retention;
        this.guard=guard;
        this.query=query;
        this.rule=rule;
        this.authority=authority;
        this.batch=batch;
        this.submission=submission;
        this.plans=plans;
    }

    /** 동일 메뉴의 유형별 목록이며 개별 대상에 대한 접근 필터를 함께 적용한다. */
    public PageResult<LogExceptionQuery.Row> list(Kind kind,Map<String,List<String>> params) {
        return guard.readScoped("log-settings:view",actor->query.list(actor,kind,params));
    }

    /** 대상 검색에는 사용 가능한 업무 ID와 이름만 포함한다. */
    public record Option(String code,String name) {}

    /** 한 번에 모든 거래를 브라우저로 가져오지 않고 검색 결과만 제한해 보낸다. */
    public List<Option> targets(String scope,String keyword) {
        if (keyword.length()>144) throw SafeFailure.invalid("keyword","검색어를 줄여 주세요.");
        if ("NODE".equals(scope)) return guard.readScoped("log-settings:edit",actor->rule.nodes(actor,keyword.strip()));
        var kind=switch (scope) {
            case "ADAPTER" -> ConfigurationKind.ADAPTER;
            case "API" -> ConfigurationKind.TRADE;
            default -> throw SafeFailure.invalid("scope","대상 유형을 확인하세요.");
        };
        var term=keyword.strip().toLowerCase(Locale.ROOT);
        return guard.readScoped("log-settings:edit",actor->authority.operating(actor).items().values().stream()
                .filter(row->row.type().kind()==kind && actor.scope(row.type().menu()+":view").allows(row.id()))
                .filter(row->(row.code()+" "+row.document().name()).toLowerCase(Locale.ROOT).contains(term))
                .limit(101).<Option>map(row->new Option(row.code(),row.document().name()))
                .sorted(Comparator.comparing(row->row.code())).toList());
    }

    /** 변경 번호는 최신 편집본 기준이다. 아직 적용한 적 없는 신규 예외는 active가 없다. */
    public record Detail(String code,long revision,LogPolicy document,LogPolicy active,LogPolicy common,
                         boolean edit,boolean create,boolean sync,boolean keyReady,boolean status,boolean delete,
                         Long appliedRevision,ConfigurationAuthority.Impact impact) {}

    /** 활성 대상의 권한을 직접 검사하여 목록에 없는 대상의 URL 접근도 차단한다. */
    public Detail detail(Kind kind,String code) {
        ConfigurationCode.require(code);
        return guard.readScoped("log-settings:view",actor->{
            var latest=authority.latest(actor,LogPolicy.TYPE,code);
            var policy=latest.document();
            if (kind!=policy.kind()) throw SafeFailure.missing();
            var base=authority.operating(actor);
            var common=base.find(LogPolicy.TYPE,kind.code()).orElseThrow(SafeFailure::missing);
            actor.requireObject("log-settings:view",common.id());
            if (policy.scope()==LogPolicy.Scope.NODE) rule.requireNode(actor,policy.target());
            for (var link:policy.links()) {
                var target=base.find(link.kind(),link.code()).orElseThrow(SafeFailure::missing);
                actor.requireObject(target.type().menu()+":view",target.id());
            }
            var active=base.find(LogPolicy.TYPE,code).orElse(null);
            return new Detail(code,latest.revision(),policy,active==null ? null : active.document(),common.document(),
                    actor.scope("log-settings:edit").allows(latest.id()),ObjectActions.of(actor,"log-settings").create(),
                    actor.scope("log-settings:sync").allows(latest.id()),plans.keyReady(),
                    actor.scope("log-settings:status").allows(latest.id()),actor.scope("log-settings:delete").allows(latest.id()),
                    active==null?null:active.revision(),
                    authority.impact(actor,latest,null));
        });
    }

    /** 검증과 저장은 동일한 서버 입력 경계를 사용한다. */
    public record Input(String code,Long revision,LogPolicy document,ConfigurationBatch.Evidence evidence,
                        String reason,boolean immediate,String previewDigest) {
        ConfigurationChange<@NonNull LogPolicy> change(Kind kind) {
            ConfigurationCode.require(code);
            if (document==null || document.kind()!=kind) throw SafeFailure.invalid("kind","로그 유형을 확인하세요.");
            return new ConfigurationChange<>(LogPolicy.TYPE,code,revision,document,null);
        }
    }

    /** 호출자의 대상과 정책 변경 내용만 검증하며 운영 스냅샷은 교체하지 않는다. */
    public ConfigurationBatch.Evidence validate(Kind kind,Input input) {
        return guard.readScoped("log-settings:edit",actor->batch.validateForm(actor,input.change(kind)));
    }

    /** 현재 사용자가 수정할 수 있는 공통 정책을 검증한 후 대상 규모만 조회한다. */
    public LogRetentionPreview.Impact preview(Input input) {
        return guard.readScoped("log-settings:edit",actor->{
            var change=input.change(Kind.DB);
            var next=input.document().database();
            if (next==null) throw SafeFailure.invalid("scope","환경 공통 정책을 선택하세요.");
            var evidence=batch.validateForm(actor,change);
            var current=authority.operating(actor).part(LogPlans.Compiled.class).defaults(Kind.DB).database();
            return retention.inspect(actor,evidence,current,next);
        });
    }

    /** 공통 DB 정책의 보존 단축은 별도 미리보기 확인 없이 저장할 수 없다. */
    public ConfigurationBatch.Result save(Kind kind,Input input) {
        return guard.changeObject("log-settings:edit",actor->{
            var change=input.change(kind);
            var db=input.document().database();
            if (db!=null) {
                var current=authority.operating(actor).part(LogPlans.Compiled.class).defaults(Kind.DB).database();
                if (LogRetentionPreview.shorter(current,db))
                    retention.confirm(actor,batch.validateForm(actor,change),db,input.previewDigest());
            }
            return batch.saveForm(actor,change,input.evidence(),input.reason(),submission,input.immediate());
        });
    }
}
