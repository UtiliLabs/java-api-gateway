package io.utililabs.jag.configuration.revision;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.configuration.ConfigurationRows;
import java.sql.Types;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationLink;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.TimeOrderedId;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 설정 객체와 버전을 저장한다. 저장된 버전의 내용은 고치지 않고 새 버전을 더한다.
 * 요약값은 DB가 정규화한 JSON으로 계산한다. 칸 순서나 공백이 달라도 같은 내용이면 같은 값이 된다.
 */
public final class RevisionStore {
    /** 묶음으로 승인한 미적용 후보를 일반 설정 편집에서 분리하지 않는다. */
    public boolean bundled(UUID version) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM approval_request WHERE kind='CONFIG' AND status='APPROVED'
                    AND requested_payload->'members' @> jsonb_build_array(jsonb_build_object('version',CAST(:v AS uuid))))
                """).param("v",version).query(Boolean.class).single();
    }

    private static final String DIGEST = """
            sha256(convert_to(concat_ws(':', CAST(:kind AS text), CAST(:schema AS text),
                CAST(CAST(:document AS jsonb) AS text)), 'UTF8') || COALESCE(CAST(:secret AS bytea), ''))
            """;
    private final JdbcClient db;
    private final DocumentCodec codec;

    /** 업무 저장과 같은 데이터 원천을 쓰는 클라이언트를 받는다. */
    public RevisionStore(JdbcClient db, DocumentCodec codec) {
        this.db = db;
        this.codec = codec;
    }

    /** 대상과 최신 버전을 읽고 커밋할 때까지 다른 변경을 막는다. 업무 ID는 대소문자까지 같아야 한다. */
    public Optional<Head> lock(String environment, ConfigurationKind kind, String code) {
        Optional<Head> head = JdbcRows.optional(db.sql("""
                SELECT o.object_id, o.state, o.current_version_id, v.version_id, v.revision, v.state AS stage,
                       encode(v.digest, 'hex') AS digest
                  FROM config_object o
                  JOIN LATERAL (
            """ + ConfigurationRows.LATEST + """
                ) v ON true
                 WHERE o.environment = :env AND o.object_type = :kind
                   AND lower(o.object_code COLLATE "C") = lower(CAST(:code AS varchar) COLLATE "C") AND o.object_code = :code
                   FOR UPDATE OF o
                """).param("env", environment).param("kind", kind.name()).param("code", code)
                .<Head>query((row, _) -> new Head(row.getObject("object_id", UUID.class), ObjectState.valueOf(row.getString("state")),
                        row.getObject("current_version_id", UUID.class), row.getObject("version_id", UUID.class),
                        row.getLong("revision"), VersionState.valueOf(row.getString("stage")), row.getString("digest"))));
        // 복구가 활성화되기 직전에 기존 코드에 새 후보를 쓰면 폐기 대상이 바뀌거나 후보가 숨겨진다.
        if (head.isPresent() && db.sql("""
                SELECT EXISTS (SELECT 1 FROM operation_job j WHERE j.kind='SYNC' AND j.scope=:env
                  AND j.state='RUNNING' AND j.payload->>'cause'='ROLLBACK'
                  AND j.payload->'changes' @> jsonb_build_array(jsonb_build_object('object',CAST(:object AS uuid))))
                """).param("env",environment).param("object",head.get().object()).query(Boolean.class).single())
            throw io.utililabs.jag.shared.SafeFailure.conflict("CONFIG.BUSY","복구 중인 설정입니다. 적용 결과 확인 후 다시 시도하세요.");
        return head;
    }

    /** 새 설정을 등록한다. 대소문자만 다른 ID나 폐기된 ID가 있으면 만들지 않고 비어 있는 값을 돌려준다. */
    public Optional<UUID> register(String environment, ConfigurationKind kind, String code, UUID actor) {
        UUID id = UUID.randomUUID();
        int created = db.sql("""
                INSERT INTO config_object (object_id, object_type, object_code, environment, state, created_by)
                VALUES (:id, :kind, :code, :env, 'DRAFT', :actor) ON CONFLICT DO NOTHING
                """).param("id", id).param("kind", kind.name()).param("code", code).param("env", environment)
                .param("actor", actor, Types.OTHER).update();
        return created == 1 ? Optional.of(id) : Optional.empty();
    }

    /** 삭제한 ID도 재사용하지 않는다. 동시 등록은 최종 INSERT의 유일 제약으로 다시 확인한다. */
    public boolean exists(String environment, ConfigurationKind kind, String code) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM config_object WHERE environment=:env AND object_type=:kind
                                AND lower(object_code COLLATE "C")=lower(CAST(:code AS varchar) COLLATE "C"))
                """).param("env",environment).param("kind",kind.name()).param("code",code).query(Boolean.class).single();
    }

    /** 저장하지 않고 요약값만 계산한다. 바뀐 내용이 없는 저장을 가려낸다. */
    public String digest(ConfigurationType<?> type, ConfigurationDocument document, byte[] secret) {
        return db.sql("SELECT encode(" + DIGEST + ", 'hex')").param("kind", type.kind().name())
                .param("schema", type.schema()).param("document", codec.write(document))
                .param("secret", secret, Types.BINARY).query(String.class).single();
    }

    /** 잠근 편집본의 다음 번호부터 할당한다. 롤백한 뒤에도 이미 쓴 이력 번호를 재사용하지 않는다. */
    public <T extends ConfigurationDocument> ConfigurationItem<T> append(ConfigurationType<T> type, UUID object, String code,
                                                                       long revision, T document, byte[] secret,
                                                                       VersionState state, UUID actor) {
        UUID version = TimeOrderedId.next();
        var written = db.sql("""
                INSERT INTO config_version (version_id, object_id, revision, kind, schema_version, document,
                                            secret_cipher, digest, state, created_by)
                VALUES (:id, :object, greatest(:revision,
                      (SELECT max(revision)+1 FROM config_version WHERE object_id=:object)),
                        :kind, :schema, CAST(:document AS jsonb), :secret,
                """ + DIGEST + ", :state, :actor) RETURNING encode(digest, 'hex'), revision")
                .param("id", version).param("object", object).param("revision", revision)
                .param("kind", type.kind().name()).param("schema", type.schema()).param("document", codec.write(document))
                .param("secret", secret, Types.BINARY).param("state", state.name()).param("actor", actor, Types.OTHER)
                .query((row,_) -> new ConfigurationItem<>(object,version,row.getLong(2),type,code,document,secret,
                        row.getString(1))).single();
        db.sql("UPDATE config_object SET updated_by = :actor, updated_at = " + RowRevision.TOUCHED + " WHERE object_id = :id")
                .param("actor", actor, Types.OTHER).param("id", object).update();
        return written;
    }

    /** 버전이 가리키는 대상을 기록한다. 사용처 조회와 삭제 차단이 이 표를 쓴다. */
    public void link(UUID version, ConfigurationLink link, UUID object, UUID target) {
        db.sql("""
                INSERT INTO config_reference (from_version_id, to_version_id, relation_kind, slot, object_id, detail_key)
                VALUES (:from, :to, :relation, :slot, :object, :detail)
                """).param("from", version).param("to", target).param("relation", link.relation())
                .param("slot", link.slot()).param("object", object).param("detail", link.detail(), Types.VARCHAR).update();
    }

    /** 이 버전의 참조를 이미 기록했는지 확인한다. */
    public boolean linked(UUID version) {
        return db.sql("SELECT EXISTS (SELECT 1 FROM config_reference WHERE from_version_id = :id)").param("id", version)
                .query(Boolean.class).single();
    }

    /** 한 번도 적용하지 않은 설정을 폐기한다. 운영 구성에 들어 있는 설정은 적용 작업으로만 폐기한다. */
    public void discard(UUID object, UUID actor) {
        db.sql("UPDATE config_object SET state = 'RETIRED', updated_by = :actor, updated_at = " + RowRevision.TOUCHED
                        + " WHERE object_id = :id AND current_version_id IS NULL")
                .param("actor", actor, Types.OTHER).param("id", object).update();
    }

    /** 승인 단계를 옮긴다. 예상한 단계가 아니면 바꾸지 않고 거짓을 돌려준다. */
    public boolean move(UUID version, List<VersionState> from, VersionState to, UUID actor) {
        return db.sql("""
                UPDATE config_version SET state = :to, updated_by = :actor, updated_at = clock_timestamp()
                 WHERE version_id = :id AND state IN (:from)
                """).param("to", to.name()).param("actor", actor, Types.OTHER).param("id", version)
                .param("from", from.stream().map(value -> value.name()).toList()).update() == 1;
    }

    /**
     * 잠근 설정의 현재 모습이다.
     *
     * @param active 지금 운영 중인 버전. 한 번도 적용하지 않았으면 null이다
     * @param version 가장 최근에 저장한 버전
     */
    public record Head(UUID object, ObjectState state, UUID active, UUID version, long revision, VersionState stage,
                       String digest) {}

    /** 설정 객체의 수명이다. 사용 여부와 다르며 폐기하면 되돌리지 않는다. */
    public enum ObjectState {
        /** 한 번도 적용하지 않았다. */
        DRAFT,
        /** 운영 구성에 들어 있다. */
        ACTIVE,
        /** 폐기했다. 업무 ID는 다시 쓸 수 없다. */
        RETIRED
    }
}
