package io.utililabs.jag.bootstrap.node;

import org.jspecify.annotations.NonNull;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;

/** 관리 역할을 가진 노드에서만 등록한다. 게이트웨이 전용 노드에는 관리 기능의 객체와 경로를 하나도 만들지 않는다. */
public final class AdminNodeCondition implements Condition {
    /** 역할 설정이 잘못되면 어느 쪽으로도 추측하지 않고 기동을 멈춘다. */
    @Override
    public boolean matches(@NonNull ConditionContext context, @NonNull AnnotatedTypeMetadata metadata) {
        return NodeRole.read(context.getEnvironment()).contains(NodeRole.ADMIN);
    }
}
