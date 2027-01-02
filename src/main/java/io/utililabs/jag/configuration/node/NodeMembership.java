package io.utililabs.jag.configuration.node;

import java.sql.Array;
import java.sql.Types;
import java.util.Arrays;
import java.util.Locale;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.LongStream;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.NodeSettings;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * 인스턴스를 등록하고 살아 있음을 알린다. 거래 ID의 유일성은 인스턴스 ID를 한 프로세스만 쓴다는 사실에 기대므로
 * 등록 행과 디스크 기록이 같은 기동을 가리킬 때만 이어 쓴다. 기간이 지났다는 이유로 다른 호스트의 ID를 넘겨받지 않는다.
 */
public final class NodeMembership implements AutoCloseable {
    private static final int GENERATIONS = 30_000;
    private static final long RESERVE_MILLIS = 60_000;
    private static final String SAME_NAME =
            "environment = :env AND lower(node_name COLLATE \"C\") = lower(CAST(:name AS varchar) COLLATE \"C\")";
    private final JdbcClient db;
    private final TransactionTemplate transaction;
    private final NodeSettings settings;
    private final NodeRecordFile file;
    private volatile NodeRecord record;
    private String txCode;

    /** 서버 표시명과 별개로 DB에서 한 번 배정한 고정 길이 코드를 쓴다. */
    public String transactionCode() { return java.util.Objects.requireNonNull(txCode); }
    private volatile io.utililabs.jag.shared.GidFormat gid;

    /** 기동 또는 직전 상태 보고에서 확정된 형식이다. */
    public io.utililabs.jag.shared.GidFormat gid() { return java.util.Objects.requireNonNull(gid); }

    private boolean loadGid(java.sql.ResultSet row) throws java.sql.SQLException {
        long revision = row.getLong("gid_revision");
        if (gid == null || gid.revision() != revision) {
            gid = new io.utililabs.jag.shared.GidFormat(row.getString("gid_code"),row.getString("gid_format"),revision);
        }
        return true;
    }

    /** 디스크 잠금을 먼저 잡는다. 이후 {@link #join(String)}이 성공해야 등록된 인스턴스가 된다. */
    public NodeMembership(JdbcClient db, TransactionTemplate transaction, NodeSettings settings) {
        this.db = db;
        this.transaction = transaction;
        this.settings = settings;
        this.file = NodeRecordFile.open(settings.directory());
        try {
            this.record = file.read();
        } catch (RuntimeException failure) {
            // 생성자가 실패하면 Spring 종료 콜백이 없으므로 획득한 파일 잠금을 여기서 풀어야 한다.
            file.close();
            throw failure;
        }
    }

    /** DB에 연결하지 못해도 이어서 기동할 수 있는 기록이 있는지 확인한다. */
    public boolean known() {
        return record.confirmed() != null;
    }

    /**
     * 새 기동으로 등록한다. 디스크 기록을 먼저 남기고 DB를 확정하므로 중간에 종료해도 다음 기동이 같은 인스턴스로 이어진다.
     *
     * @throws NodeRefused 다른 호스트가 쓰는 ID이거나 여러 대에서 인스턴스 ID를 정하지 않았다
     */
    public NodeIdentity join(String checkedVersion) {
        UUID boot = UUID.randomUUID();
        try {
            transaction.executeWithoutResult(_ -> register(boot, checkedVersion));
        } catch (DuplicateKeyException raced) {
            throw inUse();
        }
        record = record.confirm();
        file.write(record);
        return new NodeIdentity(record.node(), settings.name(), boot, record.generation());
    }

    private void register(UUID boot, String checkedVersion) {
        // 설치 명령과 같은 키를 공유 모드로 잡고, 사전 검사 후 스키마가 변경되었으면 등록하지 않는다.
        boolean available = db.sql("""
                SELECT pg_try_advisory_xact_lock_shared(hashtext(current_database()), hashtext(current_schema()))
                """).query(Boolean.class).single();
        if (!available || !db.sql("""
                SELECT success AND version = :version FROM flyway_schema_history
                 WHERE version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1
                """).param("version", checkedVersion).query(Boolean.class).optional().filter(Boolean.TRUE::equals).isPresent()) {
            throw new NodeRefused("SCHEMA_CHANGED", "설치가 진행 중이거나 스키마 버전이 바뀌었습니다. 설치 완료 후 다시 기동하십시오.");
        }
        // 여러 대가 동시에 처음 기동해도 한 대씩 판정한다.
        db.sql("SELECT pg_advisory_xact_lock(hashtextextended('jag.node.join', 0))").query((_, _) -> true).single();
        refuseAnonymous();
        var registered = db.sql("SELECT node_id, boot_id, boot_generation, txid_hwm, "
                        + "COALESCE(lease_until > clock_timestamp(), false) AS alive FROM node_instance WHERE " + SAME_NAME
                        + " FOR UPDATE").param("env", settings.environment()).param("name", settings.name())
                .query((row, _) -> new Registered(row.getObject("node_id", UUID.class), row.getObject("boot_id", UUID.class),
                        row.getInt("boot_generation"), slots(row.getArray("txid_hwm")), row.getBoolean("alive"))).optional();
        int generation = (Math.max(record.generation(), registered.map(value -> value.generation()).orElse(-1)) + 1) % GENERATIONS;
        var node = registered.map(row -> claim(row)).orElse(record.node());
        record = record.starting(node, boot, generation,
                registered.map(value -> value.reserved()).orElseGet(() -> new long[NodeRecord.SLOTS]));
        file.write(record);
        if (registered.isEmpty()) {
            db.sql("INSERT INTO node_instance (node_id, node_name, environment, software_version, state)"
                            + " VALUES (:node, :name, :env, :version, 'STARTING')")
                    .param("node", node).param("name", settings.name()).param("env", settings.environment())
                    .param("version", settings.version()).update();
        }
        describe(boot);
    }

    /** 인수 명령이 비워 둔 행이거나 이 호스트가 마지막으로 쓴 행일 때만 이어 쓴다. */
    private UUID claim(Registered row) {
        // 디스크 복제본도 이전 기동 값을 갖는다. 임대 중인 원본과 동시 채번하지 않는다.
        if (row.alive()) {
            throw inUse();
        }
        if (row.boot() == null || row.node().equals(record.node()) && record.owns(row.boot())) {
            return row.node();
        }
        throw inUse();
    }

    private static NodeRefused inUse() {
        return new NodeRefused("NODE_ID_IN_USE", "다른 호스트가 쓰는 인스턴스 ID입니다. jag.instance.id에 다른 값을 지정하십시오."
                + " 이전 호스트를 폐기했다면 중지를 확인한 뒤 jag setup takeover를 실행하십시오.");
    }

    /** 여러 대가 이름 없이 실행되면 거래 ID가 겹친다. 이름 없는 한 대가 있는 동안에는 다른 인스턴스도 받지 않는다. */
    private void refuseAnonymous() {
        boolean crowded = db.sql("SELECT EXISTS (SELECT 1 FROM node_instance WHERE environment = :env"
                        + " AND lease_until > clock_timestamp() AND upper(node_name) <> upper(:name)"
                        + " AND (:single OR upper(node_name) = :anonymous))")
                .param("env", settings.environment()).param("name", settings.name())
                .param("single", settings.name().toUpperCase(Locale.ROOT).equals(NodeSettings.SINGLE))
                .param("anonymous", NodeSettings.SINGLE).query(Boolean.class).single();
        if (crowded) {
            throw new NodeRefused("NODE_ID_REQUIRED",
                    "인스턴스가 2대 이상이면 모든 인스턴스에 서로 다른 jag.instance.id를 지정해야 합니다.");
        }
    }

    private void describe(UUID boot) {
        db.sql("""
                UPDATE node_instance
                   SET boot_id = :boot, boot_generation = :generation, txid_hwm = CAST(:reserved AS bigint[]),
                       gid_applied = NULL, software_version = :version, state = 'STARTING', ready = false,
                       last_sync_attempt_at = NULL, last_sync_success_at = NULL,
                       applied_snapshot_id = NULL, applied_generation = NULL, last_error = NULL,
                       advertised_ip = CAST(:address AS inet), service_port = :gateway, management_port = :admin,
                       context_path = :context, business_connectors = CAST(:connectors AS jsonb),
                       reserved_db_connections = :connections,
                       heartbeat_at = clock_timestamp(), lease_until = clock_timestamp() + interval '20 seconds'
                 WHERE node_id = :node RETURNING tx_code,gid_code,gid_format,gid_revision
                """).param("boot", boot).param("generation", record.generation()).param("reserved", literal(record.reserved()))
                .param("version", settings.version()).param("address", settings.address(), Types.VARCHAR)
                .param("gateway", settings.gatewayPort(), Types.INTEGER).param("admin", settings.adminPort(), Types.INTEGER)
                .param("context", settings.contextPath())
                .param("connectors", JsonMapper.shared().writeValueAsString(settings.connectors()))
                .param("connections", settings.databaseConnections()).param("node", record.node()).query((r,_) -> {
                    txCode = r.getString("tx_code");
                    return loadGid(r);
                }).single();
    }

    /**
     * 살아 있음과 현재 상태를 알리고 거래 ID 예약을 DB에도 남긴다. 다른 기동이 이 행을 가져갔으면 거짓이다.
     * 인수·복구로 등록이 비워진 행은 새 기동만 점유한다. 이전 기동의 늦은 보고는 거절한다.
     */
    public boolean beat(NodeIdentity identity, State state, boolean ready, String problem) {
        var current = record;
        return db.sql("""
                UPDATE node_instance
                   SET boot_id = :boot, boot_generation = :generation, gid_applied = :applied,
                       state = :state, ready = :ready AND applied_generation IS NOT NULL, last_error = :problem,
                       txid_hwm[CAST(:slot AS integer)] = GREATEST(txid_hwm[CAST(:slot AS integer)], :reserved),
                       heartbeat_at = clock_timestamp(), lease_until = clock_timestamp() + interval '20 seconds'
                 WHERE node_id = :node AND boot_id = :boot RETURNING gid_code,gid_format,gid_revision
                """).param("applied",gid().revision()).param("state", state.name()).param("ready", ready).param("problem", problem, Types.VARCHAR)
                .param("slot", current.slot() + 1).param("reserved", current.reserved()[current.slot()])
                .param("generation", identity.generation()).param("node", identity.id()).param("boot", identity.boot())
                .query((r,_) -> loadGid(r)).optional().orElse(false);
    }

    /** 중지 상태에서 재기동한 업무 서버는 명시적으로 복귀하기 전까지 신규 유입을 받지 않는다. */
    public boolean drained(NodeIdentity identity) {
        return db.sql("SELECT drain_state IS NOT NULL FROM node_instance WHERE node_id=:node AND boot_id=:boot")
                .param("node",identity.id()).param("boot",identity.boot()).query(Boolean.class)
                .optional().orElseThrow(NodeMembership::inUse);
    }

    /** 정상 종료를 알린다. 다른 인스턴스가 하트비트 만료를 기다리지 않게 한다. */
    public void leave(NodeIdentity identity) {
        db.sql("UPDATE node_instance SET state = CASE WHEN state='EXCLUDED' THEN state ELSE 'OFFLINE' END, ready = false, lease_until = clock_timestamp()"
                + " WHERE node_id = :node AND boot_id = :boot").param("node", identity.id()).param("boot", identity.boot()).update();
    }

    /** 새 거래 ID를 시작할 수 있는 가장 이른 시각(밀리초)이다. 같은 세대 끝자리를 쓰던 과거 기동의 예약보다 뒤다. */
    public long start(long now) {
        long floor = record.reserved()[record.slot()] + 1;
        if (floor - now > RESERVE_MILLIS) {
            throw new NodeRefused("TXID_CLOCK_BEHIND", "서버 시계가 마지막으로 쓴 거래 ID 시각보다 뒤처져 있습니다. 시계를 맞춘 뒤 기동하십시오.");
        }
        return Math.max(now, floor);
    }

    /** 주어진 시각부터 1분을 더 쓸 수 있게 디스크에 확정한다. DB에는 다음 하트비트가 남긴다. 저장하지 못하면 예외를 던진다. */
    public long reserve(long millis) {
        synchronized (file) {
            long until = millis + RESERVE_MILLIS;
            var next = record.reserve(record.slot(), until);
            file.write(next);
            // 디스크 확정 전의 값을 하트비트나 다른 예약 요청에서 관측하지 않게 한다.
            record = next;
            return until;
        }
    }

    /** 디스크 잠금을 푼다. */
    @Override
    public void close() {
        file.close();
    }

    private static long[] slots(Array values) throws java.sql.SQLException {
        return Arrays.stream((Long[]) values.getArray()).mapToLong(value -> value.longValue()).toArray();
    }

    private static String literal(long[] values) {
        return LongStream.of(values).mapToObj(Long::toString).collect(Collectors.joining(",", "{", "}"));
    }

    private record Registered(UUID node, UUID boot, int generation, long[] reserved, boolean alive) {}

    /** 인스턴스의 실행 상태다. 공통 코드 NODE와 1:1이다. */
    public enum State {
        STARTING, READY, NOT_READY, DRAINING, OFFLINE, UNKNOWN
    }
}
