package io.utililabs.jag.admin.rbac.web;

import java.util.List;
import java.util.Map;

import io.utililabs.jag.admin.rbac.OperatingChoiceService;
import io.utililabs.jag.configuration.OperatingChoices;
import io.utililabs.jag.admin.rbac.RoleAuthorityEvidence;
import io.utililabs.jag.admin.rbac.RoleGroupQuery;
import io.utililabs.jag.admin.rbac.RoleGroupQuery.Grants;
import io.utililabs.jag.admin.rbac.RoleGroupQuery.Option;
import io.utililabs.jag.admin.rbac.RoleGroupQuery.Row;
import io.utililabs.jag.admin.rbac.RoleGroupService;
import io.utililabs.jag.admin.rbac.GroupApprovalPolicies;
import io.utililabs.jag.admin.rbac.RoleObjectScope;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.RowRevision;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;

/** 권한 그룹 관리 경로. 그룹은 그룹 ID로 가리킨다. */
@ManagementApi
public class RoleGroupController {
    private static final String VIEW = "role-groups:view";
    private final ManagementGuard guard;
    private final RoleGroupQuery groups;
    private final RoleGroupService service;
    private final RoleAuthorityEvidence evidence;
    private final OperatingChoiceService choices;

    RoleGroupController(ManagementGuard guard, RoleGroupQuery groups, RoleGroupService service,
                        RoleAuthorityEvidence evidence, OperatingChoiceService choices) {
        this.choices = choices;
        this.guard = guard;
        this.groups = groups;
        this.service = service;
        this.evidence = evidence;
    }

    /** 환경 전체에 적용되는 운영 선택을 읽는다. */
    @GetMapping("/operating-choices")
    OperatingChoices choices() {
        return choices.read();
    }

    /** 선택 변경과 기본값 복귀 모두 같은 버전과 권한으로 처리한다. */
    @PutMapping("/operating-choices")
    OperatingChoices saveChoices(@RequestHeader(name = "If-Match", required = false) String revision,
                                 @RequestBody Map<String, Object> body) {
        return choices.save(RowRevision.parse(revision), body);
    }

    /** 조건에 맞는 그룹 한 페이지를 돌려준다. */
    @GetMapping("/role-groups")
    PageResult<Row> list(@RequestParam MultiValueMap<String, String> request) {
        return guard.read(VIEW, _ -> groups.list(request));
    }

    /** 그룹 하나의 기본 정보를 돌려준다. */
    @GetMapping("/role-groups/{id}")
    Row find(@PathVariable String id) {
        return guard.read(VIEW, _ -> groups.find(id));
    }

    /** 권위 저장 버전과 인스턴스별 확인 결과를 읽는다. 별도의 배포를 실행하지 않는다. */
    @GetMapping("/role-groups/{id}/apply-status")
    List<RoleAuthorityEvidence.Confirmation> status(@PathVariable String id) {
        return guard.read(VIEW, _ -> evidence.confirmations(id));
    }

    /** 모든 그룹의 메뉴·버튼 권한을 돌려준다. */
    @GetMapping("/role-group-actions")
    List<RoleGroupQuery.Action> actions() {
        return guard.read(VIEW, _ -> groups.actions());
    }

    /** 각 그룹의 명시 허용과 명시 거부를 조회한다. */
    @GetMapping("/role-group-grants")
    List<Grants> grants() {
        return guard.read(VIEW, _ -> groups.grants());
    }

    /** 그룹 하나의 메뉴·버튼 권한을 돌려준다. */
    @GetMapping("/role-groups/{id}/grants")
    Grants grants(@PathVariable String id) {
        return guard.read(VIEW, _ -> groups.grants(id));
    }

    /** 계정에 배정할 그룹 선택지를 돌려준다. 그룹 관리 권한이 없어도 계정 화면에서 쓴다. */
    @GetMapping("/role-group-options")
    List<Option> options() {
        return guard.read("admin-accounts:view", groups::options);
    }

    /** 그룹을 등록한다. */
    @PostMapping("/role-groups")
    @ResponseStatus(HttpStatus.CREATED)
    Row create(@RequestBody Map<String, Object> body) {
        return found(service.create(body));
    }

    /** 이름·설명·사용 여부를 고친다. */
    @PatchMapping("/role-groups/{id}")
    Row edit(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String revision,
             @RequestBody Map<String, Object> body) {
        service.edit(id, RowRevision.parse(revision), body);
        return found(id);
    }

    /** 메뉴·버튼 권한을 통째로 저장한다. */
    @PutMapping("/role-groups/{id}/grants")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeGrants(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String revision,
                      @RequestBody Map<String, Object> body) {
        service.changeGrants(id, RowRevision.parse(revision), body);
    }

    /** 등록 대상과 그룹의 대상별 예외를 조회한다. */
    @GetMapping("/role-groups/{id}/scopes")
    List<RoleObjectScope.Target> scopes(@PathVariable String id, @RequestParam(defaultValue = "") String q) {
        return service.scopes(id, q);
    }

    /** 지정한 대상의 권한만 교체한다. */
    @PutMapping("/role-groups/{id}/scopes/{object}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeScope(@PathVariable String id, @PathVariable java.util.UUID object,
                     @RequestHeader(name = "If-Match", required = false) String revision, @RequestBody Map<String, Object> body) {
        service.changeScope(id, RowRevision.parse(revision), object, body);
    }

    /** 사용을 중지한다. */
    @PostMapping("/role-groups/{id}/disable")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disable(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String revision,
                 @RequestBody Map<String, Object> body) {
        service.status(id, RowRevision.parse(revision), false, body);
    }

    /** 중지한 그룹을 다시 사용한다. */
    @PostMapping("/role-groups/{id}/enable")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void enable(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String revision,
                @RequestBody Map<String, Object> body) {
        service.status(id, RowRevision.parse(revision), true, body);
    }

    /** 그룹을 삭제한다. */
    @PostMapping("/role-groups/{id}/delete")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String revision,
                @RequestBody Confirmed body) {
        service.delete(id, RowRevision.parse(revision), body.password(), body.values());
    }

    /** 현재 그룹의 기능별 기본값과 재정의 값을 조회한다. */
    @GetMapping("/role-groups/{id}/approval-policies")
    List<GroupApprovalPolicies.Rule> policies(@PathVariable String id) {
        return service.policies(id);
    }

    /** 그룹 버전이 같을 때만 선택한 기능의 결재 설정을 저장하거나 복귀한다. */
    @PutMapping("/role-groups/{id}/approval-policies")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePolicy(@PathVariable String id, @RequestHeader(name="If-Match",required=false) String revision,
                      @RequestBody Map<String,Object> body) {
        service.changePolicy(id,RowRevision.parse(revision),body);
    }

    private Row found(String id) {
        return guard.read(VIEW, _ -> groups.find(id));
    }

    /** 삭제하는 관리자의 비밀번호와 사유다. */
    record Confirmed(char[] password, Map<String, Object> values) {}
}
