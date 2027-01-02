package io.utililabs.jag.bootstrap.node;

import org.jspecify.annotations.NonNull;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;

/** 업무 역할에서만 거래 경로와 자원을 만든다. 관리 전용 노드에는 연결 풀과 감시 스레드가 없다. */
public final class GatewayNodeCondition implements Condition {
    /** 역할 설정이 잘못되면 어느 쪽으로도 추측하지 않고 기동을 멈춘다. */
    @Override
    public boolean matches(@NonNull ConditionContext context, @NonNull AnnotatedTypeMetadata metadata) {
        return NodeRole.read(context.getEnvironment()).contains(NodeRole.GATEWAY);
    }
}
