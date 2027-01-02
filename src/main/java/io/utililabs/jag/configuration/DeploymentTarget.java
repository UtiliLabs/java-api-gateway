package io.utililabs.jag.configuration;

import java.util.UUID;

/** 적용·예약·재적용·롤백 확인창의 업무 서버다. 같은 이름이어도 기동 ID가 바뀌면 다시 확인한다. */
public record DeploymentTarget(String name,UUID boot) {}
