package io.utililabs.jag.transaction;

import io.utililabs.jag.shared.JdbcRows;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.transaction.journal.JournalStore;
import io.utililabs.jag.transaction.journal.OfflineJournal;
import jakarta.jms.JMSException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 운영 중인 노드를 제외하고 임대가 끝난 저널을 설치 도구에서만 복구한다. */
public final class JournalMaintenance {
    private final JdbcClient db;
    private final TransactionTemplate transaction;
    private final JournalStore store;
    private final AdministrationAudit audit;

    /** 실행 역할의 연결만 받는다. 감사와 실제 적재를 별도 단위로 확정한다. */
    public JournalMaintenance(@NonNull DataSource source, boolean statistics) {
        db = JdbcClient.create(source);
        transaction = new TransactionTemplate(new JdbcTransactionManager(source));
        transaction.setTimeout(10);
        store = new JournalStore(new NamedParameterJdbcTemplate(source), transaction, statistics);
        audit = new AdministrationAudit(db);
    }

    /** 복원본을 읽는 import만 운영 경로를 별도로 받는다. 복구·보류 해제 시 운영 경로 인수는 null이다. */
    public record Request(String environment, String instance, Path path, String operator, String reason,
                          boolean replay, Path original) {}

    /** 정상 처리와 보류 및 선행 기록 대기 수를 함께 보고한다. */
    public record Result(long processed, long pending, long held) {}

    /** 소유권과 감사가 확인되어야 디스크를 연다. 실패 시 원문을 출력하지 않고 잔여 건수를 재확인한다. */
    public Result execute(Request request) {
        var root = request.path();
        if (!root.isAbsolute() || !Files.isDirectory(root, LinkOption.NOFOLLOW_LINKS)
                || List.of("journal", "bindings", "paging", "large-messages").stream()
                        .anyMatch(part -> !Files.isDirectory(root.resolve(part), LinkOption.NOFOLLOW_LINKS))) {
            throw new IllegalArgumentException("기존 인스턴스의 저널 경로를 확인하십시오.");
        }
        if (request.original() != null) checkIsolation(root, request.original());
        var reference = UUID.randomUUID().toString();
        var node = transaction.execute(_ -> {
            var id = JdbcRows.required(db.sql("""
                    SELECT node_id FROM node_instance WHERE node_name=:name AND environment=:env
                      AND (lease_until IS NULL OR lease_until <= clock_timestamp())
                      AND (heartbeat_at IS NULL OR heartbeat_at < clock_timestamp() - interval '20 seconds')
                     FOR UPDATE
                    """).param("name", request.instance()).param("env", request.environment())
                    .query(UUID.class).optional(), () -> new IllegalStateException("중지한 인스턴스만 복구할 수 있습니다."));
            record(request, id, reference, "시작");
            return id;
        });
        OfflineJournal.Counts counts;
        try {
            counts = OfflineJournal.run(root, node, request.environment(), request.replay(), store);
        } catch (JMSException | RuntimeException failed) {
            transaction.executeWithoutResult(_ -> record(request, node, reference, "중단 · 잔여 기록 확인 필요"));
            throw new IllegalStateException("저널 복구 중단");
        }
        transaction.executeWithoutResult(_ -> record(request, node, reference,
                "처리 " + counts.processed() + " · 대기 " + counts.pending() + " · 보류 " + counts.held()));
        return new Result(counts.processed(), counts.pending(), counts.held());
    }

    // 운영 경로와 중첩된 복원본은 브로커를 열기 전에 차단한다. 상위 디렉터리의 링크도 해소한다.
    static void checkIsolation(Path root, Path original) {
        try {
            var restored = root.toRealPath();
            var live = original.toAbsolutePath().normalize();
            var ancestor = live;
            while (ancestor != null && Files.notExists(ancestor, LinkOption.NOFOLLOW_LINKS)) {
                ancestor = ancestor.getParent();
            }
            if (ancestor == null) throw new java.io.IOException();
            live = ancestor.toRealPath().resolve(ancestor.relativize(live));
            if (restored.startsWith(live) || live.startsWith(restored)) {
                throw new IllegalArgumentException("복원본은 운영 저널과 분리한 디렉터리에 두십시오.");
            }
        } catch (java.io.IOException unavailable) {
            throw new IllegalArgumentException("복원본과 운영 저널 경로를 확인할 수 없습니다.");
        }
    }

    private void record(Request request, UUID node, String reference, String state) {
        var action = request.original() != null ? "격리 저널 복원본 적재" : request.replay() ? "저널 보류 해제" : "저널 적재 복구";
        audit.record(request.environment(), null, reference, AuditEntry.of(AuditAction.SETUP, "instances", node,
                request.instance()).summary(action + " · " + state + " · 확인자 " + request.operator()).reason(request.reason()));
    }
}
