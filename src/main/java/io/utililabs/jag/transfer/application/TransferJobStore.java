package io.utililabs.jag.transfer.application;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.transfer.manifest.TransferPackage;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 이관 파일의 소유자·대상 환경·완성 여부를 기존 작업 원장에 기록한다. 파일은 보호 조각에만 저장한다. */
final class TransferJobStore {
    private static final tools.jackson.databind.json.JsonMapper JSON = tools.jackson.databind.json.JsonMapper.builder().build();
    private final JdbcClient db;

    TransferJobStore(JdbcClient db) {
        this.db = db;
    }

    void begin(ManagementActor actor, UUID job, TransferPackage data, String direction, int bytes) {
        int rows = db.sql("""
                INSERT INTO operation_job(job_id,kind,state,scope,owner,payload,expires_at,idempotency_key)
                VALUES (:id,'TRANSFER','RUNNING',:env,:actor,
                        jsonb_build_object('source',CAST(:source AS text),'destination',CAST(:destination AS text),
                           'direction',CAST(:direction AS text),'bytes',CAST(:bytes AS integer),'schema',1,
                           'package',CAST(:package AS uuid),'items',CAST(:items AS integer)),
                        transaction_timestamp()+make_interval(hours => :hours),:key)
                ON CONFLICT (kind,idempotency_key) DO NOTHING
                """).param("id",job).param("actor",actor.userId()).param("env",actor.environment())
                .param("hours",TransferLimits.current().hours())
                .param("source",data.source().name()).param("destination",data.destination().name())
                .param("package",data.id()).param("direction",direction).param("bytes",bytes)
                .param("items",data.items().size()).param("key",actor.environment()+"/"+direction+"/"+data.id()).update();
        if (rows!=1) throw SafeFailure.conflict("TRANSFER.DUPLICATE","이미 등록한 패키지입니다. 이관 내역을 확인하세요.");
    }

    void complete(ManagementActor actor, UUID job, byte[] bytes) {
        complete(actor,job,bytes,null);
    }

    void complete(ManagementActor actor,UUID job,byte[] bytes,io.utililabs.jag.configuration.ConfigurationBatch.Result result) {
        int rows = db.sql("""
                UPDATE operation_job SET approval_id=:approval,
                    payload=payload || jsonb_build_object('deployment',CAST(:deployment AS uuid),'saved',CAST(:saved AS jsonb)),
                    digest=:digest,state='SUCCESS',completed_at=clock_timestamp()
                 WHERE job_id=:id AND owner=:owner AND scope=:env AND kind='TRANSFER' AND state='RUNNING'
                """).param("approval",result==null ? null : result.approval(),java.sql.Types.OTHER)
                .param("saved",result==null ? "[]" : JSON.writeValueAsString(result.saved()))
                .param("deployment",result==null ? null : result.deployment(),java.sql.Types.OTHER)
                .param("digest",io.utililabs.jag.transfer.manifest.TransferPackageCodec.digest(bytes)).param("id",job)
                .param("owner",actor.userId()).param("env",actor.environment()).update();
        if (rows!=1) throw SafeFailure.conflict();
    }

    /** 다른 환경의 파일과 일반 작업은 건드리지 않는다. 이관 내역에는 감사용 요약값만 남긴다. */
    void expire(String environment) {
        db.sql("""
                WITH expired AS (
                    SELECT c.job_id,c.part_no,c.chunk_no FROM operation_artifact_chunk c
                      JOIN operation_job j ON j.job_id=c.job_id
                     WHERE j.kind='TRANSFER' AND j.scope=:env AND c.expires_at<=clock_timestamp()
                     ORDER BY c.expires_at,c.job_id LIMIT 32 FOR UPDATE OF c SKIP LOCKED)
                DELETE FROM operation_artifact_chunk c USING expired e
                 WHERE (c.job_id,c.part_no,c.chunk_no)=(e.job_id,e.part_no,e.chunk_no)
                """).param("env",environment).update();
    }
}
