package io.utililabs.jag.policy.response.management;

import io.utililabs.jag.adapter.*;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.policy.*;
import io.utililabs.jag.policy.response.*;
import io.utililabs.jag.shared.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 등록 유형만 분기하고 단건 검증·승인·폐기는 공통 정책 저장기에 맡긴다. */
public final class ResponseManagement {
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final ConfigurationBatch batch;
    private final Handler codes;
    private final Handler messages;

    /** 유형은 서버가 선택하며 요청자가 권한 키를 보내지 않는다. */
    public ResponseManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
                              ConfigurationBatch.Submission submission,AdministrationAudit audit) {
        this.guard=guard;
        this.authority=authority;
        this.batch=batch;
        codes=new Handler(ResponseSetting.CODE,submission,audit);
        messages=new Handler(ResponseSetting.MESSAGE,submission,audit);
    }

    private final class Handler extends PolicyManagement<@NonNull ResponseSetting> {
        Handler(ConfigurationType<@NonNull ResponseSetting> type,ConfigurationBatch.Submission submission,AdministrationAudit audit) {
            super(type,"응답 코드",ResponseManagement.this.guard,ResponseManagement.this.authority,
                    ResponseManagement.this.batch,submission,audit);
        }
    }

    /** 정책과 메시지의 업무 ID가 같아도 다른 설정으로 처리한다. */
    public enum Kind { CODE, MESSAGE }

    /** 관리 경계에서 명시적으로 정한 저장 유형을 사용한다. */
    public PolicyManagement<@NonNull ResponseSetting> handler(Kind kind) {
        return switch (kind) { case CODE -> codes; case MESSAGE -> messages; };
    }

    /** 참조 선택은 ID와 이름만 공개한다. */
    public record Option(String code,String name) {}
    /** 설정에서 사용 가능한 참조 종류다. */
    public enum Reference { API, ADAPTER, CHANNEL, MESSAGE, HEADER }

    /** 실제 승인본과 객체별 조회 범위를 먼저 교차한 후 선택지를 만든다. */
    public List<Option> options(Reference ref,String adapter,String keyword) {
        if (keyword.length()>144) throw SafeFailure.invalid("keyword","검색어를 줄여 주세요.");
        return guard.readScoped(ResponseSetting.CODE.menu()+":edit",actor->{
            var snapshot=authority.operating(actor);
            var term=keyword.strip().toLowerCase(Locale.ROOT);
            if (ref==Reference.CHANNEL) {
                var row=snapshot.find(AdapterDocument.TYPE,adapter).orElseThrow(SafeFailure::missing);
                actor.requireObject(AdapterDocument.TYPE.menu()+":view",row.id());
                if (!row.document().enabled()) return List.<Option>of();
                return row.document().channels().stream().filter(c->c instanceof HttpClientChannel && c.enabled())
                        .<Option>map(c->new Option(c.key(),c.name())).filter(o->matches(o,term)).limit(101).toList();
            }
            var kind=switch (ref) {
                case API -> ConfigurationKind.TRADE;
                case ADAPTER,CHANNEL -> ConfigurationKind.ADAPTER;
                case MESSAGE -> ConfigurationKind.MESSAGE;
                case HEADER -> ConfigurationKind.FORWARD;
            };
            return snapshot.items().values().stream().filter(row->row.type().kind()==kind && row.document().enabled()
                            && actor.scope(row.type().menu()+":view").allows(row.id()))
                    .filter(row->switch (row.document()) {
                        case AdapterDocument doc -> doc.channels().stream().anyMatch(c->c instanceof HttpClientChannel && c.enabled());
                        case AssignmentDocument doc -> doc.direction()==ValueItemDocument.Direction.RESPONSE
                                && !snapshot.part(AssignmentPlans.Compiled.class).plans().get(row.code()).needsBody();
                        case TradeDocument _, ErrorMessageDocument _ -> true;
                        default -> false;
                    }).<Option>map(row->new Option(row.code(),row.document().name())).filter(o->matches(o,term))
                    .sorted(Comparator.comparing(o->o.code())).limit(101).toList();
        });
    }

    private static boolean matches(Option option,String term) {
        return (option.code()+" "+option.name()).toLowerCase(Locale.ROOT).contains(term);
    }

    /** 입력한 정책만을 대상으로 한 가상 판정이다. 대상 서버로 요청을 보내지 않는다. */
    public record Trial(String digest,boolean matched,int status,String internal,String message,String headerPolicy,String body) {
        @Override public String toString() { return "응답 정책 시험"; }
    }

    /** 실제 승인 참조와 입력 지문을 대조한다. 미등록 원본은 그대로 두고 메시지 교체와 안내 문구를 구분한다. */
    public Trial sample(ConfigurationChange<@NonNull ResponseSetting> change,ResponseDocument.Stage stage,
                        String original,int status,String tid) {
        if (!(change.requiredDocument() instanceof ResponseDocument doc) || stage==null || original==null
                || original.isBlank() || status<100 || status>599 || stage==ResponseDocument.Stage.GATEWAY && status<400
                || stage==ResponseDocument.Stage.TARGET && !Integer.toString(status).equals(original))
            throw SafeFailure.invalid("original","원본 코드와 HTTP 상태를 확인하세요.");
        return guard.readScoped(ResponseSetting.CODE.menu()+":edit",actor->{
            var evidence=batch.inspectForm(actor,change);
            var active=authority.operating(actor);
            if (active.generation()!=evidence.generation()) throw SafeFailure.conflict();
            String digest=evidence.checks().getFirst().digest();
            for (var row:doc.mappings()) {
                if (row.stage()!=stage || !row.original().equals(original)) continue;
                if (stage==ResponseDocument.Stage.GATEWAY && status!=row.status())
                    throw SafeFailure.invalid("status","자체 오류의 HTTP 상태는 바꿀 수 없습니다.");
                String body=null;
                if (row.messageId()!=null) {
                    var ref=active.find(ResponseSetting.MESSAGE,row.messageId()).orElseThrow(SafeFailure::conflict);
                    actor.requireObject(ResponseSetting.MESSAGE.menu()+":view",ref.id());
                    if (!(ref.document() instanceof ErrorMessageDocument msg) || !msg.enabled()
                            || msg.status()!=row.status() || !msg.internal().equals(row.internal())) throw SafeFailure.conflict();
                    body=render(msg,tid);
                }
                return new Trial(digest,true,row.status(),row.internal(),row.message(),row.headerPolicy(),body);
            }
            return new Trial(digest,false,status,null,null,null,null);
        });
    }

    private static String render(ErrorMessageDocument message,String tid) {
        try {
            return new String(message.compile().render(tid),StandardCharsets.UTF_8);
        } catch (IllegalArgumentException invalid) {
            throw SafeFailure.invalid("tid","시험 거래 ID를 확인하세요.");
        }
    }

    /** 표준 직렬화기로 가상 입력만 렌더한다. 메시지 조회 권한이 있어야 한다. */
    public String preview(String code,long revision,String tid) {
        var item=messages.detail(code);
        RowRevision.require(item.revision(),revision);
        if (!(item.document() instanceof ErrorMessageDocument message)) throw SafeFailure.conflict();
        return render(message,tid);
    }
}
