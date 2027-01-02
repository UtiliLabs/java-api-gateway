package io.utililabs.jag.approval.request;

import io.utililabs.jag.configuration.deployment.DeploymentPlan.Mode;
import tools.jackson.databind.JsonNode;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.approval.request.ConfigurationRequestStore.Request;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.CandidateAuthority;
import io.utililabs.jag.configuration.CandidateAuthority.Candidate;
import io.utililabs.jag.configuration.CandidateAuthority.Decision;
import io.utililabs.jag.configuration.ConfigurationChange;
import io.utililabs.jag.configuration.ConfigurationCode;
import io.utililabs.jag.shared.FieldFailure;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 거래 신청·승인·철회·적용의 공통 실행 경계다. 각 변경은 권한 재확인부터 감사까지 한 번에 확정한다. */
public final class TradeApprovalService implements io.utililabs.jag.configuration.ConfigurationBatch.Submission {
    /** 이관·엑셀 공통 저장기가 검증한 구성 전체를 한 신청으로 고정한다. */
    @Override public UUID request(ManagementActor actor,List<Candidate> members,String reason,boolean immediate) {
        var text = comment(reason,true);
        var request = requests.submit(actor,primary(members),text,null,members);
        record(actor,request.candidate(),AuditAction.REQUEST,request.id(),text,"설정 묶음 신청 "+members.size()+"건",null);
        if (immediate) decide(actor,request,Decision.APPROVE,text);
        return request.id();
    }

    private static Candidate primary(List<Candidate> members) {
        return members.stream().filter(item -> "apis".equals(item.menu())).findFirst().orElseThrow(SafeFailure::conflict);
    }

    private static boolean approvable(ManagementActor actor,List<Candidate> members) {
        return members.stream().allMatch(item -> actor.scope(item.menu()+":view").allows(item.object())
                && (!"apis".equals(item.menu()) || actor.scope("apis:approve").allows(item.object())));
    }

    private static List<UUID> versions(List<Candidate> members) {
        return members.stream().flatMap(item -> item.dependencies().stream()).distinct().sorted().toList();
    }

    private final ManagementGuard guard;
    private final CandidateAuthority candidates;
    private final ConfigurationRequestStore requests;
    private final AdministrationAudit audit;

    /** 관리 노드에서 공통 가드와 후보 저장기를 사용한다. */
    public TradeApprovalService(ManagementGuard guard, CandidateAuthority candidates, JdbcClient db,
                                AdministrationAudit audit) {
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
            var item = saveDraft(actor, candidates.type(ConfigurationKind.TRADE), code, revision, document);
            requests.validateChannels(actor, item);
            record(actor, item, AuditAction.SAVE, null, null, "거래 초안 저장", null);
            if (submit || immediate) return submit(actor, code, item.revision(), reason, immediate);
            return new Outcome(null, null, code, item.revision(), "DRAFT", null);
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

    private Outcome submit(ManagementActor actor, String code, long revision, String reason, boolean immediate) {
        ConfigurationCode.require(code);
        var text = comment(reason, true);
        var item = candidates.submit(actor, candidates.type(ConfigurationKind.TRADE), code, revision);
        var request = requests.submit(actor, item, text);
        record(actor, item, AuditAction.REQUEST, request.id(), text, "거래 승인 신청", null);
        if (immediate) return decide(actor, request, Decision.APPROVE, "즉시 승인");
        return outcome(request, request.status(), null);
    }

    /** 다건 승인·반려는 요청 번호 순으로 잠그고 하나라도 충돌하면 모든 변경과 감사를 취소한다. */
    public List<Outcome> decide(List<Selection> selected, boolean approve, String reason) {
        return guard.changeObject("apis:approve", actor -> {
            actor.require("approvals:view");
            if (selected == null || selected.isEmpty() || selected.size()>100 || selected.stream().anyMatch(java.util.Objects::isNull)
                    || selected.stream().map(Selection::id).distinct().count()!=selected.size()) {
                throw SafeFailure.invalid("selected", "중복 없이 1~100건을 선택하세요.");
            }
            var text = comment(reason, !approve);
            candidates.begin(actor);
            return selected.stream().sorted(Comparator.comparing(Selection::id))
                    .map(row -> {
                        try {
                            var request = requests.lock(actor, row.id(), row.digest());
                            return decide(actor, request, approve ? Decision.APPROVE : Decision.REJECT, text);
                        } catch (SafeFailure failure) {
                            if (selected.size() == 1) throw failure;
                            // 오류가 난 입력 행만 알려 주고 다른 행의 자료나 권한 여부는 노출하지 않는다.
                            throw new SafeFailure(failure.kind(), failure.code(), failure.getMessage(),
                                    List.of(new FieldFailure("selected[" + selected.indexOf(row) + "]",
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
            if (!actor.userId().equals(request.applicant())) throw SafeFailure.forbidden();
            return decide(actor, request, Decision.WITHDRAW, comment(reason, true));
        });
    }

    private Outcome decide(ManagementActor actor, Request request, Decision decision, String reason) {
        if (!"SUBMITTED".equals(request.status())) throw SafeFailure.conflict();
        if (decision == Decision.REJECT && request.applicant().equals(actor.userId())) throw SafeFailure.forbidden();
        if (!request.members().isEmpty()) candidates.decideGroup(actor,request.members(),decision);
        else candidates.decide(actor, candidates.type(ConfigurationKind.TRADE), request.candidate(), decision);
        var status = requests.decide(actor, request, decision, reason);
        var action = switch (decision) {
            case APPROVE -> AuditAction.APPROVE;
            case REJECT -> AuditAction.REJECT;
            case WITHDRAW -> AuditAction.WITHDRAW;
        };
        record(actor, request.candidate(), action, request.id(), reason, status, null);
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
    public record Preview(List<UUID> versions, List<ReferenceChange> changes, boolean canApprove) {}

    /** 조회 전용 스냅샷에서 계산한다. 접수할 때는 환경 잠금을 잡고 다시 계산한다. */
    public Preview preview(Selection row) {
        return guard.readScoped("apis:sync", actor -> preview(actor,row));
    }

    Preview preview(ManagementActor actor,Selection row) {
        var request = requests.select(actor, row.id(), row.digest(), false);
        if (!"APPROVED".equals(request.status())) throw SafeFailure.conflict();
        if (!request.members().isEmpty()) {
            var refreshed = candidates.previewGroup(actor,request.members());
            var changes = new java.util.LinkedHashSet<ReferenceChange>();
            for (int i=0;i<refreshed.size();i++) changes.addAll(requests.changes(actor,request.members().get(i),refreshed.get(i)));
            return new Preview(versions(refreshed),List.copyOf(changes),approvable(actor,refreshed));
        }
        var current = candidates.preview(actor, candidates.type(ConfigurationKind.TRADE), request.candidate());
        return new Preview(current.dependencies(), requests.changes(actor, request.candidate(), current),
                actor.scope("apis:approve").allows(current.object()));
    }

    /** 적용 권한자가 별도 요청한 경우에만 적용 작업 번호를 돌려준다. 작업 접수는 노드 적용 성공과 다르다. */
    public Outcome apply(Selection row, String reason, List<UUID> confirmed) {
        return guard.changeObject("apis:sync", actor -> apply(actor,row,reason,confirmed,Mode.ALL));
    }

    Outcome apply(ManagementActor actor,Selection row,String reason,List<UUID> confirmed,Mode mode) {
        candidates.begin(actor);
        var request = requests.lock(actor, row.id(), row.digest());
        if (!"APPROVED".equals(request.status())) throw SafeFailure.conflict();
        var text = comment(reason, true);
        if (!request.members().isEmpty()) return applyGroup(actor,request,text,confirmed,mode);
        var current = candidates.preview(actor, candidates.type(ConfigurationKind.TRADE), request.candidate());
        if (!current.dependencies().equals(confirmed)) {
            throw SafeFailure.conflict("CONFIG.REFERENCES_CHANGED", "참조 변경됨 · 다시 검증 필요");
        }
        if (!current.equals(request.candidate())) {
            var renewed = candidates.renew(actor, candidates.type(ConfigurationKind.TRADE), request.candidate(), confirmed, request.applicant());
            request = requests.submit(actor, renewed, text, request);
            record(actor, renewed, AuditAction.REQUEST, request.id(), text, "참조 변경 재신청", null);
            if (!actor.scope("apis:approve").allows(renewed.object())) {
                return outcome(request, request.status(), null);
            }
            decide(actor, request, Decision.APPROVE, text);
        }
        var job = candidates.apply(actor, candidates.type(ConfigurationKind.TRADE), request.candidate(), text,mode);
        record(actor, request.candidate(), AuditAction.SYNC_ALL, request.id(), text, "승인 거래 적용 요청", job);
        return outcome(request, "APPROVED", job);
    }

    private Outcome applyGroup(ManagementActor actor,Request request,String text,List<UUID> confirmed,Mode mode) {
        var refreshed = candidates.previewGroup(actor,request.members());
        if (!versions(refreshed).equals(confirmed)) throw SafeFailure.conflict();
        if (!refreshed.equals(request.members())) {
            var renewed = candidates.renewGroup(actor,request.members(),refreshed,request.applicant());
            request = requests.submit(actor,primary(renewed),text,request,renewed);
            record(actor,request.candidate(),AuditAction.REQUEST,request.id(),text,"설정 묶음 재신청",null);
            if (!approvable(actor,renewed)) return outcome(request,request.status(),null);
            decide(actor,request,Decision.APPROVE,text);
        }
        var job = candidates.applyGroup(actor,request.members(),text,mode);
        record(actor,request.candidate(),AuditAction.SYNC_ALL,request.id(),text,"설정 묶음 적용 요청",job);
        return outcome(request,"APPROVED",job);
    }

    private static Outcome outcome(Request request, String status, UUID deployment) {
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
