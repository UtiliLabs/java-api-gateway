package io.utililabs.jag.configuration.revision;

import java.sql.Types;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 적용 구성(release)과 운영 버전 포인터를 저장한다. 구성은 한 번 만들면 항목을 바꾸지 않는다.
 * 포인터를 바꾸는 메서드는 {@link #lock}으로 환경을 잠근 트랜잭션에서만 부른다.
 */
public final class ReleaseStore {
    private final JdbcClient db;

    /** 업무 저장과 같은 데이터 원천을 쓰는 클라이언트를 받는다. */
    public ReleaseStore(JdbcClient db) {
        this.db = Objects.requireNonNull(db);
    }

    /** 운영 버전을 읽는다. 설치가 만든 첫 버전이 항상 있다. */
    public Active active(String environment) {
        return pointer(environment, "");
    }

    /** 운영 버전을 읽고 커밋할 때까지 다른 저장·적용이 끼어들지 못하게 한다. */
    public Active lock(String environment) {
        // 자동 커밋이면 조회 직후 잠금이 풀려 설정의 일부만 저장될 수 있다.
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("운영 버전 잠금에는 변경 트랜잭션이 필요합니다.");
        }
        return pointer(environment, " FOR UPDATE");
    }

    private Active pointer(String environment, String lock) {
        return db.sql("SELECT snapshot_id, generation FROM active_release WHERE environment = :env" + lock)
                .param("env", environment)
                .query((row, n) -> new Active(row.getObject("snapshot_id", UUID.class), row.getLong("generation"))).single();
    }

    /**
     * 기준 구성에서 바뀐 항목만 갈아 끼운 새 구성을 만든다. 버전이 없는 변경은 구성에서 뺀다.
     * 요약값은 항목의 식별자와 내용 요약값을 식별자 순서로 이어 계산하며 인스턴스가 적재할 때 같은 식으로 대조한다.
     */
    public Opened open(String environment, UUID base, Collection<Change> changes) {
        UUID id = UUID.randomUUID();
        return db.sql("""
                WITH changed AS (
                    SELECT CAST(object_id AS uuid) AS object_id, CAST(version_id AS uuid) AS version_id
                      FROM unnest(CAST(:objects AS text[]), CAST(:versions AS text[])) AS c(object_id, version_id)),
                items AS (
                    SELECT object_id, to_version_id AS version_id FROM config_reference
                     WHERE snapshot_id = :base AND object_id NOT IN (SELECT object_id FROM changed)
                    UNION ALL
                    SELECT object_id, version_id FROM changed WHERE version_id IS NOT NULL),
                opened AS (
                    INSERT INTO release_snapshot (snapshot_id, environment, snapshot_no, manifest_hash, state)
                    SELECT :id, :env,
                           (SELECT COALESCE(MAX(snapshot_no), 0) + 1 FROM release_snapshot WHERE environment = :env),
                           sha256(convert_to(COALESCE(string_agg(CAST(i.object_id AS text) || encode(v.digest, 'hex'), ''
                                                                 ORDER BY i.object_id), ''), 'UTF8')), 'PREPARING'
                      FROM items i JOIN config_version v ON v.version_id = i.version_id
                    RETURNING snapshot_id, manifest_hash),
                stored AS (
                    INSERT INTO config_reference (snapshot_id, object_id, to_version_id, relation_kind, slot)
                    SELECT o.snapshot_id, i.object_id, i.version_id, 'ITEM', '' FROM items i CROSS JOIN opened o)
                SELECT manifest_hash FROM opened
                """).param("id", id).param("env", environment).param("base", base)
                .param("objects", changes.stream().map(change -> change.object().toString()).toArray(String[]::new))
                .param("versions", changes.stream().map(change -> Objects.toString(change.version(), null)).toArray(String[]::new))
                .query((row, n) -> new Opened(id, row.getBytes("manifest_hash"))).single();
    }

    /**
     * 준비가 끝난 구성을 운영 버전으로 바꾸고 바뀐 항목을 세대별로 남긴다. 예상한 이전 버전이 아니면 아무것도 바꾸지 않는다.
     *
     * @return 새 세대 번호
     */
    public long activate(String environment, Active from, UUID release, List<Change> changes) {
        long next = from.generation() + 1;
        int moved = db.sql("""
                UPDATE active_release SET snapshot_id = :release, generation = :next, updated_at = clock_timestamp()
                 WHERE environment = :env AND snapshot_id = :from AND generation = :generation
                """).param("release", release).param("next", next).param("env", environment).param("from", from.release())
                .param("generation", from.generation()).update();
        if (moved != 1) {
            throw new IllegalStateException("운영 버전이 예상과 다릅니다.");
        }
        for (var change : changes) {
            db.sql("""
                    INSERT INTO config_change (environment, generation, object_id, old_version_id, new_version_id,
                                               domain_code, operation_code, digest)
                    SELECT :env, :next, o.object_id, o.current_version_id, v.version_id, :menu,
                           CASE WHEN v.version_id IS NULL THEN 'RETIRE' ELSE 'UPSERT' END, COALESCE(v.digest, p.digest)
                      FROM config_object o
                      LEFT JOIN config_version v ON v.version_id = :version
                      LEFT JOIN config_version p ON p.version_id = o.current_version_id
                     WHERE o.object_id = :object
                    """).param("env", environment).param("next", next).param("menu", change.menu())
                    .param("version", change.version(), Types.OTHER).param("object", change.object()).update();
            db.sql("UPDATE config_object SET current_version_id = :version, state = :state, updated_at = "
                            + io.utililabs.jag.shared.RowRevision.TOUCHED + " WHERE object_id = :object")
                    .param("version", change.version(), Types.OTHER).param("object", change.object())
                    .param("state", change.version() == null ? "RETIRED" : "ACTIVE").update();
        }
        // 다른 적용이 새 운영 세대를 만들면 이전 세대에 고정한 예약을 실행할 수 없다.
        var cancelled=db.sql("""
                UPDATE operation_job SET state='CANCELLED',last_error='BASE_CHANGED',completed_at=clock_timestamp()
                 WHERE scope=:env AND kind='SYNC' AND state='SCHEDULED'
                   AND CAST(payload->>'base' AS uuid) IS DISTINCT FROM :release
                """).param("env",environment).param("release",release).update();
        // 운영 전환 트랜잭션에는 건별 추가 조회를 넣지 않고 취소된 작업별 사유를 이력에 보존한다.
        if (cancelled>0) new io.utililabs.jag.audit.AdministrationAudit(db).record(environment,null,release.toString(),
                io.utililabs.jag.audit.AuditEntry.of(io.utililabs.jag.audit.AuditAction.WITHDRAW,
                        "deployment-history",release,release.toString()).summary("운영 세대 변경으로 예약 "+cancelled+"건 취소"));
        state(from.release(), ReleaseState.RETIRED);
        state(release, ReleaseState.ACTIVE);
        return next;
    }

    /** 구성의 진행 상태만 바꾼다. 항목과 요약값은 바꿀 권한도 없다. */
    public void state(UUID release, ReleaseState state) {
        db.sql("UPDATE release_snapshot SET state = :state WHERE snapshot_id = :id")
                .param("state", state.name()).param("id", release).update();
    }

    /** 운영 버전이다. 세대는 적용할 때마다 1씩 커진다. */
    public record Active(UUID release, long generation) {}

    /** 새로 만든 구성과 그 요약값이다. */
    public record Opened(UUID release, byte[] digest) {}

    /** 구성에서 바뀌는 항목이다. version이 null이면 폐기다. menu는 인스턴스별 적용 상태의 영역 코드다. */
    public record Change(UUID object, UUID version, String menu) {}

    /** 적용 구성의 상태다. 공통 코드 RELEASE와 1:1이다. */
    public enum ReleaseState {
        PREPARING, ACTIVE, PARTIAL, FAILED, RETIRED
    }
}
