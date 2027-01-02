package io.utililabs.jag.transaction.journal;

import static java.util.Objects.requireNonNull;
import io.utililabs.jag.configuration.NodeIdentity;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

/**
 * 적재 스레드에서만 쓰는 이전 기동의 순번 대조 커서다. 같은 노드의 적재 순번과 확정 구간 색인을 한 쪽씩 읽는다.
 * 관찰되지 않은 꼬리 구간이나 원인을 추정하지 않고 미확인 구간만 보고한다.
 */
final class JournalSequenceScan {
    private static final Logger LOG = LoggerFactory.getLogger(JournalSequenceScan.class);
    private static final int PAGE = 2048;
    private static final String PAGE_QUERY = """
            WITH seqs AS (
                (SELECT boot_id, record_seq AS seq, record_seq AS last_seq FROM transaction_attempt
                  WHERE node_id=:node AND boot_id<>:current AND (boot_id,record_seq) > (:boot,:seq)
                  ORDER BY boot_id,record_seq LIMIT :limit)
                UNION ALL
                (SELECT boot_id, result_record_seq AS seq, result_record_seq AS last_seq FROM transaction_trace
                  WHERE node_id=:node AND boot_id<>:current AND result_record_seq IS NOT NULL
                    AND (boot_id,result_record_seq) > (:boot,:seq)
                  ORDER BY boot_id,result_record_seq LIMIT :limit)
                UNION ALL
                (SELECT boot_id, response_record_seq AS seq, response_record_seq AS last_seq FROM transaction_trace
                  WHERE node_id=:node AND boot_id<>:current AND response_record_seq IS NOT NULL
                    AND (boot_id,response_record_seq) > (:boot,:seq)
                  ORDER BY boot_id,response_record_seq LIMIT :limit)
                UNION ALL
                (SELECT boot_id, from_seq AS seq, to_seq AS last_seq FROM journal_gap
                  WHERE node_id=:node AND boot_id<>:current AND (boot_id,from_seq) > (:boot,:seq)
                  ORDER BY boot_id,from_seq LIMIT :limit)
            )
            SELECT boot_id, seq, last_seq FROM seqs ORDER BY boot_id, seq, last_seq DESC LIMIT :limit
            """;
    private final NamedParameterJdbcTemplate db;
    private Position cursor = new Position(new UUID(0, 0), 0);

    JournalSequenceScan(NamedParameterJdbcTemplate db) {
        this.db = db;
    }

    /** 호출자가 조회 트랜잭션의 제한 시간을 정한다. 한 쪽 안에서 장기 결번도 구간 하나로 센다. */
    Page read(NodeIdentity owner) {
        var params = Map.of("node", owner.id(), "current", owner.boot(),
                "boot", cursor.boot(), "seq", cursor.sequence(), "limit", PAGE);
        List<Span> rows = db.query(PAGE_QUERY, requireNonNull(params),
                (rs, _) -> new Span(rs.getObject(1, UUID.class), rs.getLong(2), rs.getLong(3)));
        Position previous = cursor;
        int missing = 0;
        for (var row : rows) {
            long before = previous.boot().equals(row.boot()) ? previous.sequence() : 0;
            if (row.sequence() - before > 1) {
                if (++missing <= 8) {
                    LOG.warn("JOURNAL_SEQUENCE_PENDING node={} boot={} from={} to={}",
                            owner.id(), row.boot(), before + 1, row.sequence() - 1);
                }
            }
            // 이미 확인한 긴 구간 안에 늦은 복원본이 있어도 커서를 되돌리지 않는다.
            previous = new Position(row.boot(), Math.max(before, row.last()));
        }
        if (missing > 8) LOG.warn("저널 순번 대조 필요 node={} 구간 수={}", owner.id(), missing);
        return new Page(previous, missing, rows.size() < PAGE);
    }

    /** 읽기 트랜잭션이 성공했을 때만 커서를 이동한다. 다음 대조에는 보류 해제된 모든 기록을 포함한다. */
    void advance(Page page) {
        cursor = page.done() ? new Position(new UUID(0, 0), 0) : page.last();
    }

    record Page(Position last, int missing, boolean done) {}
    private record Span(UUID boot, long sequence, long last) {}
    record Position(UUID boot, long sequence) {}
}
