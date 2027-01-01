package io.utililabs.jag.bootstrap.setup;

import java.io.PrintWriter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import io.utililabs.jag.configuration.InstallationFinding;
import io.utililabs.jag.configuration.InstallationFinding.Level;
import tools.jackson.databind.json.JsonMapper;

/**
 * 설치 명령의 출력이다. 사람이 읽을 때는 항목을 찾는 대로 보이고, 자동화용이면 마지막에 JSON 한 줄만 쓴다.
 * 값은 내부 코드와 정해진 안내, 검증한 대상 이름뿐이다. 예외 원문과 비밀은 받지 않는다.
 */
public final class SetupReport {
    private final PrintWriter output;
    private final boolean json;
    private final List<InstallationFinding> findings = new ArrayList<>();

    /** 출력은 호출자가 닫는다. */
    public SetupReport(PrintWriter output, boolean json) {
        this.output = output;
        this.json = json;
    }

    void add(InstallationFinding finding) {
        findings.add(finding);
        if (!json) {
            String mark = switch (finding.level()) {
                case PASS -> "정상";
                case WARN -> "확인";
                case FAIL -> "실패";
            };
            output.printf("[%s] %s%n", mark, finding.message());
        }
    }

    void addAll(Collection<InstallationFinding> items) {
        items.forEach(this::add);
    }

    /** 고쳐야 진행할 수 있는 항목이 있으면 참이다. */
    boolean blocked() {
        return findings.stream().anyMatch(finding -> finding.level() == Level.FAIL);
    }

    /** 사람에게만 보이는 안내다. */
    void say(String text) {
        if (!json) {
            output.println(text);
        }
    }

    /** 결과를 한 번 쓰고 종료 코드를 그대로 돌려준다. */
    public int finish(int exit, String state, String next) {
        if (json) {
            var result = new LinkedHashMap<String, Object>();
            result.put("exit", exit);
            result.put("state", state);
            result.put("next", next);
            result.put("items", findings);
            output.println(JsonMapper.shared().writeValueAsString(result));
        } else {
            output.printf("%n%s · 다음: %s%n", state, next);
        }
        output.flush();
        return exit;
    }
}
