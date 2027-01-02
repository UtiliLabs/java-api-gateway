package io.utililabs.jag.transfer.application;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.PageResult;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 자기 환경의 본인 이관 작업만 반환한다. 패키지가 만료되어도 원장 조회는 가능하다. */
public final class TransferHistory {
    private static final String VISIBLE = "kind='TRANSFER' AND scope=:env AND owner=:actor";
    private static final String STATE = "CASE state WHEN 'SUCCESS' THEN 'VERIFIED' WHEN 'FAILED' THEN 'FAILED' ELSE 'PENDING' END";
    private static final String COLUMNS = """
            job_id,payload->>'source',payload->>'destination',created_at,
            """ + STATE + ",payload->>'direction',expires_at>clock_timestamp(),encode(digest,'hex'),payload->>'items',expires_at,approval_id,payload->>'deployment',payload->>'package'";
    private static final ListSchema SCHEMA = new ListSchema("-created","job_id",
            ListField.text("id","CAST(job_id AS text)"),ListField.exact("source","payload->>'source'"),
            ListField.exact("destination","payload->>'destination'"),ListField.time("created","created_at"),
            ListField.exact("status",STATE),ListField.text("packageId","payload->>'package'"));
    private final ManagementGuard guard;
    private final JdbcClient db;

    /** 원장과 동일한 관리 데이터 원천을 사용한다. */
    public TransferHistory(ManagementGuard guard,JdbcClient db) {
        this.guard = guard;
        this.db = db;
    }

    /** 검증 상태는 적용 여부를 나타내지 않는다. */
    public record Row(UUID id,String source,String destination,Instant created,String status,String direction,
                      boolean available,String digest,int items,Instant expires,UUID approval,String deployment,String packageId,
                      List<Saved> saved) {}

    /** 현재 조회할 수 있는 저장 결과만 상세 화면에 전달한다. */
    public record Saved(String kind,String code,long revision) {}

    /** 권한과 작업 소유권으로 제한한 뒤 집계한다. */
    public PageResult<Row> list(Map<String,List<String>> params) {
        return guard.read("config-transfer:view",actor -> SCHEMA.read(params).and(VISIBLE)
                .bind("env",actor.environment()).bind("actor",actor.userId()).page(db,COLUMNS,"operation_job",TransferHistory::row));
    }

    /** 파일을 전송하지 않고 작업 상태만 확인한다. */
    public Row detail(UUID id) {
        return guard.readScoped("config-transfer:view",actor -> {
            var row = JdbcRows.existing(db.sql("SELECT "+COLUMNS+" FROM operation_job WHERE "+VISIBLE+" AND job_id=:id")
                .param("env",actor.environment()).param("actor",actor.userId()).param("id",id)
                        .query(TransferHistory::row).optional());
            if (!"IMPORT".equals(row.direction())) return row;
            // 권한이 회수되거나 객체가 없어진 경우 업무 ID도 반환하지 않는다.
            var saved = db.sql("""
                    SELECT s.kind,s.code,s.revision,s.menu,o.object_id
                      FROM operation_job j
                      CROSS JOIN LATERAL jsonb_to_recordset(j.payload->'saved')
                          AS s(kind text,code text,revision bigint,menu text)
                      JOIN config_object o ON o.environment=j.scope AND o.object_type=s.kind
                          AND lower(o.object_code COLLATE "C")=lower(s.code COLLATE "C")
                      JOIN config_version v ON v.object_id=o.object_id AND v.revision=s.revision
                     WHERE j.job_id=:id AND j.scope=:env AND j.owner=:actor AND j.kind='TRANSFER'
                     ORDER BY s.kind,s.code
                    """).param("id",id).param("env",actor.environment()).param("actor",actor.userId())
                    .query((r,_) -> actor.scope(r.getString(4)+":view").allows(r.getObject(5,UUID.class))
                            ? new Saved(r.getString(1),r.getString(2),r.getLong(3)) : null)
                    .list().stream().filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.<Saved>toList());
            return new Row(row.id(),row.source(),row.destination(),row.created(),row.status(),row.direction(),
                    row.available(),row.digest(),row.items(),row.expires(),row.approval(),row.deployment(),row.packageId(),saved);
        });
    }

    private static Row row(java.sql.ResultSet r,int index) throws java.sql.SQLException {
        return new Row(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getTimestamp(4).toInstant(),
                r.getString(5),r.getString(6),"EXPORT".equals(r.getString(6)) && r.getBoolean(7),r.getString(8),r.getInt(9),r.getTimestamp(10).toInstant(),
                r.getObject(11,UUID.class),r.getString(12),r.getString(13),List.of());
    }
}
