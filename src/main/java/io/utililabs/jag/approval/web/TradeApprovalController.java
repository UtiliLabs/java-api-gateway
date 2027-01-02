package io.utililabs.jag.approval.web;

import tools.jackson.databind.JsonNode;
import io.utililabs.jag.approval.request.TradeApprovalQuery;
import io.utililabs.jag.approval.request.TradeCandidateQuery;
import io.utililabs.jag.approval.request.TradeApprovalService;
import io.utililabs.jag.approval.request.TradeApprovalService.Outcome;
import io.utililabs.jag.approval.request.TradeApprovalService.Selection;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.RowRevision;
import java.util.List;
import java.util.UUID;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 거래 작성과 본인 신청 내역, 승인함의 명령을 분리한다. 조회·변경 가드는 각 서비스가 실행한다. */
@ManagementApi
public class TradeApprovalController {
    private final TradeApprovalService service;
    private final TradeApprovalQuery query;

    private final TradeCandidateQuery candidates;

    @GetMapping("/apis")
    PageResult<TradeCandidateQuery.Row> trades(@RequestParam MultiValueMap<String,String> params) {
        return candidates.list(params);
    }

    @GetMapping("/apis/options/approval")
    io.utililabs.jag.configuration.ActionApproval approval() {
        return candidates.approval();
    }

    @GetMapping("/apis/options/scopes")
    List<io.utililabs.jag.configuration.ScopeReference> scopes(@RequestParam(defaultValue="") String keyword) {
        return candidates.scopeOptions(keyword);
    }

    @GetMapping("/apis/options/channels")
    List<TradeCandidateQuery.Channel> channels(@RequestParam(defaultValue="") String keyword) {
        return candidates.channels(keyword);
    }

    @GetMapping("/apis/{code}")
    TradeCandidateQuery.Detail trade(@PathVariable String code) {
        return candidates.detail(code);
    }

    TradeApprovalController(TradeApprovalService service, TradeApprovalQuery query, TradeCandidateQuery candidates) {
        this.candidates = candidates;
        this.service = service;
        this.query = query;
    }

    record Draft(JsonNode document, boolean submit, boolean immediate, String reason) {}
    record Submit(boolean immediate, String reason) {}
    record Decision(List<Selection> selected, String reason) {}
    record Apply(String digest, String reason, List<UUID> versions, boolean policyChanged) {}
    record Action(String digest, String reason) {}

    @GetMapping("/api-requests")
    PageResult<TradeApprovalQuery.Row> mine(@RequestParam MultiValueMap<String,String> params) {
        return query.list(true, params);
    }

    @GetMapping("/approvals")
    PageResult<TradeApprovalQuery.Row> approvals(@RequestParam MultiValueMap<String,String> params) {
        return query.list(false, params);
    }

    @GetMapping("/api-requests/{id}")
    TradeApprovalQuery.Detail request(@PathVariable UUID id) {
        return query.detail(true,id);
    }

    @GetMapping("/approvals/{id}")
    TradeApprovalQuery.Detail approval(@PathVariable UUID id) {
        return query.detail(false,id);
    }

    @PostMapping("/apis/{code}/draft")
    Outcome create(@PathVariable String code, @RequestBody Draft body) {
        return service.save(code,null,body.document(),body.submit(),body.immediate(),body.reason());
    }

    @PatchMapping("/apis/{code}/draft")
    Outcome edit(@PathVariable String code, @RequestHeader("If-Match") String revision, @RequestBody Draft body) {
        return service.save(code,RowRevision.parse(revision),body.document(),body.submit(),body.immediate(),body.reason());
    }

    @DeleteMapping("/apis/{code}/draft")
    void discard(@PathVariable String code, @RequestHeader("If-Match") String revision, @RequestBody Action body) {
        service.discard(code,RowRevision.parse(revision),body.reason());
    }

    @PostMapping("/apis/{code}/submit")
    Outcome submit(@PathVariable String code, @RequestHeader("If-Match") String revision, @RequestBody Submit body) {
        return service.submit(code,RowRevision.parse(revision),body.reason(),body.immediate());
    }

    @PostMapping("/api-requests/{id}/withdraw")
    Outcome withdraw(@PathVariable UUID id, @RequestBody Action body) {
        return service.withdraw(new Selection(id,body.digest()),body.reason());
    }

    @PostMapping("/approvals/approve")
    List<Outcome> approve(@RequestBody Decision body) {
        return service.decide(body.selected(),true,body.reason());
    }

    @PostMapping("/approvals/reject")
    List<Outcome> reject(@RequestBody Decision body) {
        return service.decide(body.selected(),false,body.reason());
    }

    @GetMapping("/approvals/{id}/apply-preview")
    TradeApprovalService.Preview preview(@PathVariable UUID id, @RequestParam String digest) {
        return service.preview(new Selection(id,digest));
    }

    @PostMapping("/approvals/{id}/apply")
    Outcome apply(@PathVariable UUID id, @RequestBody Apply body) {
        return service.apply(new Selection(id,body.digest()),body.reason(),body.versions(),body.policyChanged());
    }
}
