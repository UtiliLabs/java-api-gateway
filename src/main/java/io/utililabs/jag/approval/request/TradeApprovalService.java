package io.utililabs.jag.approval.request;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.DeploymentPolicy.Mode;
import tools.jackson.databind.JsonNode;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationBatch.Submitted;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.approval.request.ConfigurationRequestStore.Request;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.CandidateAuthority;
import io.utililabs.jag.configuration.CandidateAuthority.Candidate;
import io.utililabs.jag.configuration.ActionApproval;
import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.configuration.CandidateAuthority.Decision;
import io.utililabs.jag.configuration.ConfigurationChange;
import io.utililabs.jag.configuration.ConfigurationCode;
import io.utililabs.jag.shared.FieldFailure;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.LinkedHashSet;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 거래 신청·승인·철회·적용의 공통 실행 경계다. 각 변경은 권한 재확인부터 감사까지 한 번에 확정한다. */
public final class TradeApprovalService implements ConfigurationBatch.Submission {
    /** 이관·엑셀 공통 저장기가 검증한 구성 전체를 한 신청으로 고정한다. */
    @Override public Submitted request(ManagementActor actor,List<Candidate> members,String reason,boolean immediate) {
        var text = comment(reason,true);
        var menus = ActionApproval.menus(db);
        var rules=ActionApproval.candidates(db,actor,members,menus,candidates::separateStatus);
        if (rules.isEmpty()) throw SafeFailure.conflict();
        boolean system=true;
        for (var item:members) {
            var rule=rules.get(item.version());
            if (rule!=null && rule.required()) {
                system=false;
                actor.requireObject(item.menu()+":request",item.object());
            }
        }
        if (immediate && (system || !approvable(actor,members,rules))) throw SafeFailure.forbidden();
        var request = requests.submit(actor,primary(members,menus),text,null,members,system);
        record(actor,request.candidate(),AuditAction.REQUEST,request.id(),text,"설정 묶음 신청 "+members.size()+"건",null);
        if (!system && !immediate) return new Submitted(request.id(),null,true);
        var result=decide(actor,request,system ? Decision.SYSTEM : Decision.APPROVE,text);
        return new Submitted(request.id(),result.deployment(),false);
    }

    private static Candidate primary(List<Candidate> members,Set<String> menus) {
        return members.stream().filter(item -> menus.contains(item.menu()))
                .min(Comparator.comparing(item -> !item.menu().equals("apis"))).orElseThrow(SafeFailure::conflict);
    }

    private ActionApproval policy(ManagementActor actor, Candidate item) {
        return ActionApproval.candidate(db,item,candidates.separateStatus(item.menu()),key -> ActionApproval.resolve(db,actor,key,item.object()));
    }

    private boolean approvable(ManagementActor actor,List<Candidate> members) {
        var rules=ActionApproval.candidates(db,actor,members,ActionApproval.menus(db),candidates::separateStatus);
        return approvable(actor,members,rules);
    }

    private static boolean approvable(ManagementActor actor,List<Candidate> members,Map<UUID,ActionApproval> rules) {
        for (var item:members) {
            if (!actor.scope(item.menu()+":view").allows(item.object())) return false;
            var rule=rules.get(item.version());
            if (rule==null) continue;
            if (!actor.scope(item.menu()+":approve").allows(item.object()) || rule.required() && !rule.instant()) return false;
        }
        return true;
    }

    private static List<UUID> versions(List<Candidate> members) {
        return members.stream().flatMap(item -> item.dependencies().stream()).distinct().sorted().toList();
    }

    private final JdbcClient db;
    private final ApprovalRecheck recheck;
    private final ManagementGuard guard;
    private final CandidateAuthority candidates;
    private final ConfigurationRequestStore requests;
    private final AdministrationAudit audit;

    /** 관리 노드에서 공통 가드와 후보 저장기를 사용한다. */
    public TradeApprovalService(ManagementGuard guard, CandidateAuthority candidates, JdbcClient db,
                                AdministrationAudit audit, io.utililabs.jag.shared.ObjectScopeReader access) {
        this.recheck = new ApprovalRecheck(db, access, candidates);
        this.db = db;
        this.guard = guard;
        this.candidates = candidates;
        this.requests = new ConfigurationRequestStore(db);
        this.audit = audit;
    }

    /** 화면에서 확인한 불변 신청과 그 요약값이다. 서버가 최신 버전과 다시 대조한다. */
    public record Selection(UUID id, String digest) {
        /** SQL에 전달하기 전에 이진 요약값의 길이와 형식을 제한한다. */
        public Selection {
            if (id == null || digest == null || !digest.matches("[a-f0-9]{64}")) throw SafeFailure.conflict();
        }
    }

    /** 신청·결정 상태와 적용 작업을 구분한다. 배포한 경우에만 deployment가 있다. */
    public record Outcome(UUID approval, String digest, String code, long revision, String status, UUID deployment) {}

    /** 신규는 revision이 없고, 수정은 조회한 최신 revision을 요구한다. 즉시 승인은 별도 권한을 다시 확인한다. */
    public Outcome save(String code, Long revision, JsonNode document, boolean submit, boolean immediate, String reason) {
        return guard.changeObject("apis:edit", actor -> {
            ConfigurationCode.require(code);
            if (document == null || !document.isObject()) throw SafeFailure.invalid("document","거래 설정이 필요합니다.");
            if (!submit && !immediate) throw SafeFailure.invalid("submit","저장할 때 승인 신청 또는 즉시 승인을 선택하세요.");
            var item = saveDraft(actor, candidates.type(ConfigurationKind.TRADE), code, revision, document);
            requests.validateReferences(actor, item);
            record(actor, item, AuditAction.SAVE, null, null, "거래 저장", null);
            return submit(actor, code, item.revision(), reason, immediate);
        });
    }

    private <T extends ConfigurationDocument> Candidate saveDraft(ManagementActor actor, ConfigurationType<T> type,
                                                                     String code, Long revision, JsonNode input) {
        var document = candidates.decode(type, input.toString());
        return candidates.draft(actor, new ConfigurationChange<>(type, code, revision, document, null));
    }

    /** 일반 신청은 승인 대기 상태까지만 만든다. 신청자에게 승인 권한이 있어도 자동으로 결정하지 않는다. */
    public Outcome submit(String code, long revision, String reason, boolean immediate) {
        return guard.changeObject("apis:request", actor -> submit(actor, code, revision, reason, immediate));
    }

    private @NonNull Outcome submit(ManagementActor actor, String code, long revision, String reason, boolean immediate) {
        ConfigurationCode.require(code);
        var text = comment(reason, true);
        var item = candidates.submit(actor, candidates.type(ConfigurationKind.TRADE), code, revision);
        var rule = policy(actor,item);
        if (immediate && !rule.instant()) throw SafeFailure.forbidden();
        var request = requests.submit(actor,item,text,null,List.of(),!rule.required());
        record(actor, item, AuditAction.REQUEST, request.id(), text, "거래 승인 신청", null);
        if (!rule.required()) return decide(actor,request,Decision.SYSTEM,"그룹 결재 생략");
        if (immediate) return decide(actor, request, Decision.APPROVE, "즉시 승인");
        return outcome(request, request.status(), null);
    }

    /** 다건 승인·반려는 요청 번호 순으로 잠그고 하나라도 충돌하면 모든 변경과 감사를 취소한다. */
    public List<Outcome> decide(List<Selection> selected, boolean approve, String reason) {
        return guard.changeObject("approvals:view", actor -> {
            actor.require("approvals:view");
            if (selected == null || selected.isEmpty() || selected.size()>ConfigurationBatch.MAX_OBJECTS || selected.stream().anyMatch(java.util.Objects::isNull)
                    || selected.stream().map(value -> value.id()).distinct().count()!=selected.size()) {
                throw SafeFailure.invalid("selected", "중복 없이 1~"+ConfigurationBatch.MAX_OBJECTS+"건을 선택하세요.");
            }
            var text = comment(reason, !approve);
            candidates.begin(actor);
            return selected.stream().sorted(Comparator.comparing(value -> value.id()))
                    .<Outcome>map(row -> {
                        try {
                            var request = requests.lock(actor, row.id(), row.digest());
                            return decide(actor, request, approve ? Decision.APPROVE : Decision.REJECT, text);
                        } catch (SafeFailure failure) {
                            if (selected.size() == 1) throw failure;
                            // 오류가 난 입력 행만 알려 주고 다른 행의 자료나 권한 여부는 노출하지 않는다.
                            throw new SafeFailure(failure.kind(), failure.code(), failure.getMessage(),
                                    List.<FieldFailure>of(new FieldFailure("selected[" + selected.indexOf(row) + "]",
                                            row.id().toString(), failure.getMessage())));
                        }
                    }).toList();
        });
    }

    /** 거래 신청 내역의 본인 신청만 회수한다. 승인 화면에는 철회 경로를 제공하지 않는다. */
    public Outcome withdraw(Selection row, String reason) {
        return guard.changeObject("api-requests:edit", actor -> {
            candidates.begin(actor);
            var request = requests.lock(actor, row.id(), row.digest());
            actor.requireObject("api-requests:edit", request.id());
            // 거래 신청 내역에서 회수할 수 있는 본인 거래와 같은 묶음만 허용한다.
            if (!actor.userId().equals(request.applicant()) || !"apis".equals(request.candidate().menu()))
                throw SafeFailure.forbidden();
            return decide(actor, request, Decision.WITHDRAW, comment(reason, true));
        });
    }

    private @NonNull Outcome decide(ManagementActor actor, Request request, Decision decision, String reason) {
        return decide(actor,request,decision,reason,true);
    }

    private @NonNull Outcome decide(ManagementActor actor, Request request, Decision decision, String reason, boolean automatic) {
        if (!"SUBMITTED".equals(request.status())) throw SafeFailure.conflict();
        if (request.applicant().equals(actor.userId())) {
            if (decision == Decision.REJECT) throw SafeFailure.forbidden();
            // 일반 승인·일괄 승인 경로로 즉시 승인 금지를 우회할 수 없다.
            if (decision == Decision.APPROVE && (request.members().isEmpty()
                    ? !policy(actor,request.candidate()).instant() : !approvable(actor,request.members()))) throw SafeFailure.forbidden();
        }
        boolean ownersAllowed=true;
        if (!request.members().isEmpty()) ownersAllowed=candidates.decideGroup(actor,request.members(),decision);
        else candidates.decide(actor, candidates.type(ConfigurationKind.TRADE), request.candidate(), decision);
        var status = requests.decide(actor, request, decision, reason);
        var action = switch (decision) {
            case APPROVE, SYSTEM -> AuditAction.APPROVE;
            case REJECT -> AuditAction.REJECT;
            case WITHDRAW -> AuditAction.WITHDRAW;
        };
        record(actor, request.candidate(), action, request.id(), reason, decision==Decision.SYSTEM ? "시스템 결정 · 결재 생략" : status, null);
        // 수동 재승인 경로는 사용자가 확인한 방식으로 직접 접수한다. 자동 경로와 중복 발행하지 않는다.
        if (automatic && ownersAllowed && (decision==Decision.APPROVE || decision==Decision.SYSTEM)) {
            var members=request.members().isEmpty()?List.of(request.candidate()):request.members();
            boolean allowed=members.stream().allMatch(item->actor.scope(item.menu()+":view").allows(item.object())
                    && actor.scope(item.menu()+":sync").allows(item.object()));
            if (allowed) {
                var text=reason==null || reason.isBlank() ? "승인에 따른 자동 동기화" : reason;
                var job=request.members().isEmpty()
                        ? candidates.apply(actor,candidates.type(ConfigurationKind.TRADE),request.candidate(),text)
                        : candidates.applyGroup(actor,members,text);
                record(actor,request.candidate(),AuditAction.SYNC_ALL,request.id(),text,"승인 설정 자동 동기화 접수",job);
                return outcome(request,status,job);
            }
        }
        return outcome(request, status, null);
    }

    /** 본인이 신청한 적 없는 새 초안만 삭제한다. */
    public void discard(String code, long revision, String reason) {
        guard.changeObject("apis:delete-draft", actor -> {
            ConfigurationCode.require(code);
            var text = comment(reason, true);
            var object = candidates.discard(actor, candidates.type(ConfigurationKind.TRADE), code, revision);
            audit.record(actor, AuditEntry.of(AuditAction.DELETE, "apis", object, code).reason(text).summary("미신청 초안 삭제"));
            return null;
        });
    }

    /** 참조 문서나 비밀은 반환하지 않고 기존·현재 버전 번호만 보여 준다. */
    public record ReferenceChange(String kind, String code, Long before, Long after) {}

    /** 사용자가 확인한 버전 집합으로만 재신청할 수 있다. */
    public record Preview(List<UUID> versions, List<ReferenceChange> changes, boolean canApprove, boolean policyChanged) {}

    void requireManaged(ManagementActor actor,List<PendingDeploymentQuery.Row> rows) {
        recheck.requireManaged(actor.environment(),rows);
    }

    boolean needsReview(ManagementActor actor, Request request) {
        return recheck.needsReview(actor.environment(),request);
    }

    /** 조회 전용 스냅샷에서 계산한다. 접수할 때는 환경 잠금을 잡고 다시 계산한다. */
    public Preview preview(Selection row) {
        return guard.readScoped("apis:sync", actor -> preview(actor,row));
    }

    Preview preview(ManagementActor actor,Selection row) {
        var request = requests.select(actor, row.id(), row.digest(), false);
        if (!"APPROVED".equals(request.status())) throw SafeFailure.conflict();
        boolean changed = needsReview(actor,request);
        if (!request.members().isEmpty()) {
            var refreshed = candidates.previewGroup(actor,request.members());
            var changes = new LinkedHashSet<ReferenceChange>();
            for (int i=0;i<refreshed.size();i++) changes.addAll(requests.changes(actor,request.members().get(i),refreshed.get(i)));
            return new Preview(versions(refreshed),List.copyOf(changes),!changed && approvable(actor,refreshed),changed);
        }
        var current = candidates.preview(actor, candidates.type(ConfigurationKind.TRADE), request.candidate());
        return new Preview(current.dependencies(), requests.changes(actor, request.candidate(), current),
                !changed && policy(actor,current).instant(),changed);
    }

    /** 적용 권한자가 별도 요청한 경우에만 적용 작업 번호를 돌려준다. 작업 접수는 노드 적용 성공과 다르다. */
    public Outcome apply(Selection row, String reason, List<UUID> confirmed, boolean policyChanged) {
        return guard.changeObject("apis:sync", actor -> apply(actor,row,reason,confirmed,Mode.ALL,policyChanged));
    }

    Outcome apply(ManagementActor actor,Selection row,String reason,List<UUID> confirmed,Mode mode,boolean policyChanged) {
        candidates.begin(actor);
        var request = requests.lock(actor, row.id(), row.digest());
        if (!"APPROVED".equals(request.status())) throw SafeFailure.conflict();
        var text = comment(reason, true);
        if (needsReview(actor,request) != policyChanged)
            throw SafeFailure.conflict("CONFIG.APPROVAL_CHANGED","결재 조건이 변경되었습니다. 다시 확인하세요.");
        if (!request.members().isEmpty()) return applyGroup(actor,request,text,confirmed,mode,policyChanged);
        var current = candidates.preview(actor, candidates.type(ConfigurationKind.TRADE), request.candidate());
        if (!current.dependencies().equals(confirmed)) {
            throw SafeFailure.conflict("CONFIG.REFERENCES_CHANGED", "참조 변경됨 · 다시 검증 필요");
        }
        if (policyChanged || !current.equals(request.candidate())) {
            var renewed = candidates.renew(actor, candidates.type(ConfigurationKind.TRADE), request.candidate(), confirmed, request.applicant(),policyChanged);
            request = requests.submit(actor, renewed, text, request);
            record(actor, renewed, AuditAction.REQUEST, request.id(), text, policyChanged ? "결재 조건 변경 재신청" : "참조 변경 재신청", null);
            if (policyChanged || !policy(actor,renewed).instant()) {
                return outcome(request, request.status(), null);
            }
            decide(actor, request, Decision.APPROVE, text,false);
        }
        var job = candidates.apply(actor, candidates.type(ConfigurationKind.TRADE), request.candidate(), text,mode);
        record(actor, request.candidate(), AuditAction.SYNC_ALL, request.id(), text, "승인 거래 적용 요청", job);
        return outcome(request, "APPROVED", job);
    }

    private Outcome applyGroup(ManagementActor actor,Request request,String text,List<UUID> confirmed,Mode mode,boolean policyChanged) {
        var refreshed = candidates.previewGroup(actor,request.members());
        if (!versions(refreshed).equals(confirmed)) throw SafeFailure.conflict();
        if (policyChanged || !refreshed.equals(request.members())) {
            var renewed = candidates.renewGroup(actor,request.members(),refreshed,request.applicant(),policyChanged);
            request = requests.submit(actor,primary(renewed,ActionApproval.menus(db)),text,request,renewed);
            record(actor,request.candidate(),AuditAction.REQUEST,request.id(),text,"설정 묶음 재신청",null);
            if (policyChanged || !approvable(actor,renewed)) return outcome(request,request.status(),null);
            decide(actor,request,Decision.APPROVE,text,false);
        }
        var job = candidates.applyGroup(actor,request.members(),text,mode);
        record(actor,request.candidate(),AuditAction.SYNC_ALL,request.id(),text,"설정 묶음 적용 요청",job);
        return outcome(request,"APPROVED",job);
    }

    private static @NonNull Outcome outcome(Request request, String status, UUID deployment) {
        return new Outcome(request.id(), request.digest(), request.candidate().code(),
                request.candidate().revision(), status, deployment);
    }

    private void record(ManagementActor actor, Candidate item, AuditAction action, UUID approval, String reason,
                        String summary, UUID deployment) {
        audit.record(actor, AuditEntry.of(action, item.menu(), item.object(), item.code())
                .linked(approval, null, deployment).reason(reason).summary(summary));
    }

    private static String comment(String raw, boolean required) {
        String text = raw == null ? "" : raw.strip();
        if (required && text.isEmpty() || text.length()>500 || text.chars().anyMatch(Character::isISOControl)) {
            throw SafeFailure.invalid("reason", "사유는 제어 문자 없이 1~500자로 입력하세요.");
        }
        return text.isEmpty() ? null : text;
    }
}
