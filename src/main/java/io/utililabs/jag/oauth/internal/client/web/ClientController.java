package io.utililabs.jag.oauth.internal.client.web;

import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.oauth.ClientDocument;
import io.utililabs.jag.oauth.internal.client.ClientManagement;
import io.utililabs.jag.oauth.internal.client.ClientQuery;
import io.utililabs.jag.shared.*;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

/** 등록·수정에 Secret과 토큰 발급, 긴급 조치를 결합하지 않는다. */
@ManagementApi
public class ClientController {
    private final ClientQuery query;
    private final ClientManagement service;

    ClientController(ClientQuery query,ClientManagement service) { this.query=query; this.service=service; }

    record Input(String code,Long revision,ClientDocument document,ConfigurationAuthority.Validation validation,String reason) {}

    @GetMapping("/clients")
    PageResult<ClientQuery.Row> list(@RequestParam MultiValueMap<String,String> params) { return query.list(params); }

    @GetMapping("/clients/form/options")
    ClientManagement.Options options() { return service.options(); }

    @GetMapping("/clients/{code}")
    ClientManagement.Detail detail(@PathVariable String code) { return service.detail(code); }

    @PostMapping("/clients/validate")
    ConfigurationAuthority.Validation validate(@RequestBody Input input) {
        return service.validate(input.code(),input.revision(),input.document());
    }

    @PostMapping("/clients")
    ConfigurationAuthority.Receipt create(@RequestBody Input input) {
        if (input.revision()!=null) throw SafeFailure.conflict();
        return service.save(input.code(),null,input.document(),input.validation(),input.reason());
    }

    @PatchMapping("/clients/{code}")
    ConfigurationAuthority.Receipt update(@PathVariable String code,@RequestHeader("If-Match") String revision,
                                          @RequestBody Input input) {
        if (!code.equals(input.code()) || input.revision()==null) throw SafeFailure.conflict();
        RowRevision.require(RowRevision.parse(revision),input.revision());
        return service.save(code,input.revision(),input.document(),input.validation(),input.reason());
    }
}
