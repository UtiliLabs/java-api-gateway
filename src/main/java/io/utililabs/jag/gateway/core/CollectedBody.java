package io.utililabs.jag.gateway.core;

import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * 일반 응답과 추출이 필요한 요청을 원본 블록 순서대로 보관한다. 전체를 다시 복사하는 배열은 만들지 않는다.
 * 한 거래의 소유 스레드가 사용하며 최종 전송·실패 처리 후 반드시 닫는다.
 */
public final class CollectedBody implements AutoCloseable {
    private final BodyBudget budget;
    private final List<byte[]> blocks = new ArrayList<>();
    private long size;
    private int reserved;
    private boolean closed;

    private CollectedBody(BodyBudget budget) {
        this.budget = Objects.requireNonNull(budget);
    }

    /**
     * 제한된 입력을 끝까지 모은다. 입력은 호출자가 닫고 성공한 본문만 전송부에 인계한다.
     * I/O 오류·취소 또는 메모리 부족이면 그 자리에서 점유량을 전부 반환한다.
     */
    public static CollectedBody read(BoundedBodyStream input, BodyBudget budget, ExchangeDeadline deadline)
            throws IOException {
        var result = new CollectedBody(budget);
        boolean complete = false;
        try {
            // 빈 본문이나 정확히 한 블록의 배수인 본문에서 EOF 확인용 블록을 추가 점유하지 않는다.
            for (int first; (first = input.read()) >= 0;) {
                budget.acquire(result.reserved, deadline);
                result.reserved++;
                var block = new byte[BodyBudget.BLOCK];
                result.blocks.add(block);
                block[0] = (byte) first;
                int count = 1 + input.readNBytes(block, 1, block.length - 1);
                result.size += count;
                if (count < block.length) break;
            }
            complete = true;
            return result;
        } finally {
            if (!complete) result.close();
        }
    }

    /** 원본 길이이며 마지막 블록의 빈 공간은 제외한다. */
    public long size() {
        return size;
    }

    /** 원래 순서로 복사한다. 출력 스트림의 flush·종료는 호출자의 책임이다. */
    public void writeTo(OutputStream output) throws IOException {
        if (closed) throw new IOException("이미 반환한 본문입니다.");
        long left = size;
        for (var block : blocks) {
            int count = (int) Math.min(left, block.length);
            output.write(block, 0, count);
            left -= count;
        }
    }

    /** 예외 정리와 정상 종료 경로가 이어져도 예산은 한 번만 반환한다. */
    @Override
    public void close() {
        if (closed) return;
        closed = true;
        blocks.clear();
        budget.release(reserved);
    }
}
