package io.utililabs.jag.admin.menu.web;

import java.util.Map;

import io.utililabs.jag.admin.menu.TablePreferenceService;
import io.utililabs.jag.shared.ManagementApi;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;

/** 본인의 표 설정 경로. 다른 사람의 설정은 가리킬 방법이 없다. */
@ManagementApi
public class TablePreferenceController {
    private final TablePreferenceService preferences;

    TablePreferenceController(TablePreferenceService preferences) {
        this.preferences = preferences;
    }

    /** 모든 화면의 설정을 돌려준다. */
    @GetMapping("/me/preferences")
    Map<String, Object> read() {
        return preferences.read();
    }

    /** 화면 하나의 설정을 저장한다. */
    @PutMapping("/me/preferences/{screen}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(@PathVariable String screen, @RequestBody Map<String, Object> body) {
        preferences.save(screen, body);
    }
}
