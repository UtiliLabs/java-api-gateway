package io.utililabs.jag.configuration;

import java.util.List;
import java.util.stream.Collectors;

/** 후보 구성이 검증을 통과하지 못했다. 저장 요청은 거절하고, 인스턴스의 준비는 실패로 기록한다. */
public final class ConfigurationRejected extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private static final int SHOWN = 5;
    private final transient List<ConfigurationProblem> problems;

    /** 사유는 하나 이상이다. */
    public ConfigurationRejected(List<ConfigurationProblem> problems) {
        super(problems.stream().limit(SHOWN).map(problem -> problem.code() + ": " + problem.message())
                .collect(Collectors.joining(" / ")), null, false, false);
        this.problems = List.copyOf(problems);
    }

    /** 대상별 사유 전체다. */
    public List<ConfigurationProblem> problems() {
        return problems == null ? List.of() : problems;
    }
}
