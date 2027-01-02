package io.utililabs.jag.admin.menu.web;

import java.util.List;
import java.util.Map;

import io.utililabs.jag.admin.menu.MenuCommand;
import io.utililabs.jag.admin.menu.MenuQuery;
import io.utililabs.jag.admin.menu.MenuQuery.Item;
import io.utililabs.jag.admin.menu.MenuQuery.Snapshot;
import io.utililabs.jag.admin.menu.MenuService;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.RowRevision;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;

/** 탐색 메뉴와 메뉴 관리 경로. 변경에는 조회할 때 받은 전체 버전을 {@code If-Match}로 보낸다. */
@ManagementApi
public class MenuController {
    private final ManagementGuard guard;
    private final MenuQuery menus;
    private final MenuService service;

    MenuController(ManagementGuard guard, MenuQuery menus, MenuService service) {
        this.guard = guard;
        this.menus = menus;
        this.service = service;
    }

    /** 로그인한 관리자가 볼 수 있는 탐색 메뉴를 돌려준다. */
    @GetMapping("/navigation")
    List<Item> navigation() {
        return guard.signedIn(menus::navigation);
    }

    /** 숨긴 메뉴까지 전체 트리를 돌려준다. */
    @GetMapping("/menus")
    Snapshot tree() {
        return guard.read("menu-management:view", _ -> menus.snapshot());
    }

    /** 저장하지 않고 변경 결과를 확인한다. */
    @PostMapping("/menus/validate")
    Snapshot validate(@RequestHeader(name = "If-Match", required = false) String version,
                      @RequestBody Map<String, Object> body) {
        return service.preview(RowRevision.parse(version), MenuCommand.preview(body));
    }

    /** 탐색 그룹을 등록한다. */
    @PostMapping("/menus")
    @ResponseStatus(HttpStatus.CREATED)
    Saved create(@RequestHeader(name = "If-Match", required = false) String version, @RequestBody Map<String, Object> body) {
        return new Saved(service.apply(RowRevision.parse(version), MenuCommand.create(body)));
    }

    /** 이름·위치·순서·표시 여부를 바꾼다. */
    @PatchMapping("/menus/{id}")
    Saved edit(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String version,
               @RequestBody Map<String, Object> body) {
        return new Saved(service.apply(RowRevision.parse(version), MenuCommand.edit(id, body)));
    }

    /** 보호 메뉴도 위치·사용 여부를 유지한 채 목록의 기본 컬럼만 바꿀 수 있다. */
    @PostMapping("/menus/{id}/columns")
    Saved columns(@PathVariable String id,@RequestHeader(name="If-Match",required=false) String version,
                  @RequestBody Map<String,Object> body) {
        return new Saved(service.apply(RowRevision.parse(version),MenuCommand.columns(id,body)));
    }

    /** 표시 여부만 바꾼다. */
    @PostMapping("/menus/{id}/visibility")
    Saved visibility(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String version,
                     @RequestBody Map<String, Object> body) {
        return new Saved(service.apply(RowRevision.parse(version), MenuCommand.show(id, body)));
    }

    /** 직접 만든 빈 그룹을 삭제한다. */
    @DeleteMapping("/menus/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id, @RequestHeader(name = "If-Match", required = false) String version) {
        service.apply(RowRevision.parse(version), new MenuCommand.Remove(id));
    }

    /** 저장한 메뉴의 현재 ID다. 옮기면 요청한 ID와 다르다. */
    record Saved(String id) {}
}
