package io.utililabs.jag.admin.guard;

import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.function.Supplier;

import io.utililabs.jag.shared.SafeFailure;

/**
 * 대용량 이력 조회가 관리 DB 연결을 모두 차지하지 못하게 한다. 사용자마다 두 건, 노드 전체 네 건까지만 동시에 실행하고
 * 넘으면 기다리게 하지 않고 바로 거절한다. 실행 중인 사용자만 기억하므로 계정 수만큼 커지지 않는다.
 */
final class AdminHistoryLimit {
    private static final int PER_USER = 2;
    private static final int PER_NODE = 4;
    private final Semaphore node;
    private final int userLimit;

    AdminHistoryLimit() { this(PER_USER, PER_NODE); }

    AdminHistoryLimit(int perUser, int perNode) {
        userLimit = perUser;
        node = new Semaphore(perNode);
    }
    private final ConcurrentHashMap<UUID, Integer> running = new ConcurrentHashMap<>();

    /** 자리를 얻은 동안만 조회를 실행한다. 실패해도 자리를 돌려준다. */
    <T> T run(UUID user, Supplier<T> query) {
        if (!node.tryAcquire()) {
            throw SafeFailure.limited();
        }
        try {
            int count = running.merge(user, 1, (countBefore, increment) -> countBefore + increment);
            try {
                if (count > userLimit) {
                    throw SafeFailure.limited();
                }
                return query.get();
            } finally {
                running.computeIfPresent(user, (_, held) -> held == 1 ? null : held - 1);
            }
        } finally {
            node.release();
        }
    }
}
