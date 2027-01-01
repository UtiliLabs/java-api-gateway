package io.utililabs.jag.configuration.node;

import java.util.Arrays;
import java.util.UUID;

/**
 * 이 호스트의 디스크에 남기는 인스턴스 기록이다. DB의 등록 행이 이 호스트의 것인지 확인하고 예약한 거래 ID 범위를 기억한다.
 *
 * @param node 인스턴스의 내부 식별자
 * @param confirmed DB 등록을 확인한 마지막 기동. 한 번도 등록하지 못했으면 null이다
 * @param boot 등록을 시도한 기동. 등록 직후 종료해 확인하지 못했을 때 DB 행과 대조한다
 * @param generation 마지막 기동 세대. 처음이면 -1이다
 * @param reserved 세대 끝자리(0~9)마다 거래 ID에 쓰기로 예약한 마지막 밀리초
 */
record NodeRecord(UUID node, UUID confirmed, UUID boot, int generation, long[] reserved) {
    static final int SLOTS = 10;

    NodeRecord {
        if (node == null || generation < -1 || generation >= 30_000 || (generation == -1) != (boot == null)
                || reserved == null || reserved.length != SLOTS
                || Arrays.stream(reserved).anyMatch(value -> value < 0 || value >= Long.MAX_VALUE / 10_000)) {
            throw new IllegalArgumentException("인스턴스 식별자 또는 예약 범위가 올바르지 않습니다.");
        }
        reserved = reserved.clone();
    }

    static NodeRecord fresh() {
        return new NodeRecord(UUID.randomUUID(), null, null, -1, new long[SLOTS]);
    }

    /** 등록된 행이 이 호스트가 마지막으로 쓴 기동의 것인지 확인한다. 디스크를 복제한 다른 호스트는 기동 값이 어긋난다. */
    boolean owns(UUID registered) {
        return registered.equals(confirmed) || registered.equals(boot);
    }

    NodeRecord starting(UUID id, UUID nextBoot, int nextGeneration, long[] known) {
        long[] merged = reserved.clone();
        for (int slot = 0; slot < SLOTS; slot++) {
            merged[slot] = Math.max(merged[slot], known[slot]);
        }
        return new NodeRecord(id, confirmed, nextBoot, nextGeneration, merged);
    }

    NodeRecord confirm() {
        return new NodeRecord(node, boot, boot, generation, reserved);
    }

    NodeRecord reserve(int slot, long until) {
        long[] next = reserved.clone();
        next[slot] = Math.max(next[slot], until);
        return new NodeRecord(node, confirmed, boot, generation, next);
    }

    int slot() {
        return Math.floorMod(generation, SLOTS);
    }

    @Override
    public String toString() {
        return "NodeRecord[node=" + node + ", generation=" + generation + ", reserved=" + Arrays.toString(reserved) + "]";
    }
}
