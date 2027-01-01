package io.utililabs.jag.configuration;

/** 구성을 적용할 수 없는 이유 하나다. 대상의 종류·업무 ID와 운영자가 고칠 수 있는 설명을 담는다. */
public record ConfigurationProblem(ConfigurationKind kind, String code, String message) {}
