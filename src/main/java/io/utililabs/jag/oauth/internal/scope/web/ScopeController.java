package io.utililabs.jag.oauth.internal.scope.web;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.oauth.internal.scope.ScopeManagement;
import io.utililabs.jag.oauth.internal.scope.ScopeQuery;
import io.utililabs.jag.shared.*;
import java.util.UUID;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** Scope의 상세 주소는 인증 서버마다 중복될 수 있는 Scope 문자열 대신 객체 ID를 사용한다. */
@ManagementApi
public class ScopeController {
    private final ScopeQuery query;
    private final ScopeManagement scopes;

    ScopeController(ScopeQuery query,ScopeManagement scopes) { this.query=query; this.scopes=scopes; }

    record Input(UUID objectId,Long revision,ScopeManagement.Input document,
                 ConfigurationAuthority.Validation validation,String reason) {}
    record Removal(long generation,String reason) {}

    @GetMapping("/scopes")
    PageResult<ScopeQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/scopes/options")
    ScopeManagement.Options options() { return scopes.options(); }

    @GetMapping("/scopes/{id}")
    ScopeManagement.Detail detail(@PathVariable UUID id) { return scopes.detail(id); }

    @PostMapping("/scopes/validate")
    ConfigurationAuthority.Validation validate(@RequestBody Input input) {
        return scopes.validate(input.objectId(),input.revision(),input.document());
    }

    @PostMapping("/scopes")
    ConfigurationAuthority.Receipt create(@RequestBody Input input) {
        if (input.objectId()!=null || input.revision()!=null) throw SafeFailure.conflict();
        return scopes.save(null,null,input.document(),input.validation(),input.reason());
    }

    @PatchMapping("/scopes/{id}")
    ConfigurationAuthority.Receipt edit(@PathVariable UUID id,@RequestHeader("If-Match") String revision,
                                        @RequestBody Input input) {
        if (!id.equals(input.objectId()) || input.revision()==null) throw SafeFailure.conflict();
        RowRevision.require(RowRevision.parse(revision),input.revision());
        return scopes.save(id,input.revision(),input.document(),input.validation(),input.reason());
    }

    @DeleteMapping("/scopes/{id}")
    ConfigurationAuthority.Receipt remove(@PathVariable UUID id,@RequestHeader("If-Match") String revision,
                                          @RequestBody Removal input) {
        return scopes.remove(id,RowRevision.parse(revision),input.generation(),input.reason());
    }
}
