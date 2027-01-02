package io.utililabs.jag.transfer.application;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.keymaterial.TransferProtection;
import io.utililabs.jag.keymaterial.TransferProtection.Position;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.security.MessageDigest;
import io.utililabs.jag.transfer.manifest.TransferPackageCodec;
import static io.utililabs.jag.transfer.manifest.TransferPackageCodec.digest;
import java.sql.Timestamp;
import java.util.Arrays;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 이관 작업 하나의 완성본만 저장한다. 호출자는 권한을 재확인하고 원장과 같은 트랜잭션에서 호출한다. */
final class TransferArtifacts {
    static final int MAX_BYTES = TransferPackageCodec.LIMIT;
    private static final int CHUNK = 1024 * 1024;
    private final JdbcClient db;
    private final TransferProtection protection;

    TransferArtifacts(JdbcClient db, TransferProtection protection) {
        this.db = db;
        this.protection = protection;
    }

    void write(ManagementActor actor, UUID job, byte[] data) {
        if (data.length<1 || data.length>MAX_BYTES) throw invalid();
        var expires = JdbcRows.existing(db.sql("""
                SELECT expires_at FROM operation_job WHERE job_id=:job AND kind='TRANSFER' AND scope=:env
                 AND owner=:owner AND state='RUNNING' AND expires_at>clock_timestamp() FOR UPDATE
                """).param("job",job).param("env",actor.environment()).param("owner",actor.userId())
                .query(Timestamp.class).optional());
        db.sql("""
                INSERT INTO crypto_key_ref(key_id,purpose,key_version,external_ref,state,activated_at)
                VALUES (:key,'TRANSFER',:version,:key,'ACTIVE',transaction_timestamp())
                ON CONFLICT (key_id) DO NOTHING
                """).param("key",protection.keyId()).param("version",protection.version()).update();
        for (int offset=0; offset<data.length; offset+=CHUNK) {
            int index = offset/CHUNK;
            byte[] plain = Arrays.copyOfRange(data,offset,Math.min(offset+CHUNK,data.length));
            try {
                var cipher = protection.seal(new Position(actor.environment(),job,0,index,plain.length),plain);
                int rows = db.sql("""
                        INSERT INTO operation_artifact_chunk(job_id,part_no,chunk_no,cipher,plain_bytes,digest,key_id,expires_at)
                        SELECT :job,0,:idx,:cipher,:size,:digest,key_id,:expires FROM crypto_key_ref
                         WHERE key_id=:key AND purpose='TRANSFER' AND key_version=:version
                           AND external_ref=:key AND state='ACTIVE' AND retired_at IS NULL
                        """).param("job",job).param("idx",index).param("cipher",cipher).param("size",plain.length)
                        .param("digest",digest(plain)).param("expires",expires).param("key",protection.keyId())
                        .param("version",protection.version()).update();
                if (rows!=1) throw invalid();
            } finally {
                Arrays.fill(plain,(byte)0);
            }
        }
    }

    /** 전체 크기를 확인한 뒤 한 조각씩 읽는다. 중복·누락·만료를 포함한 모든 실패 시 조립한 원문을 폐기한다. */
    byte[] read(ManagementActor actor, UUID job) {
        record Manifest(int size,byte[] hash) {}
        var manifest = JdbcRows.existing(db.sql("""
                SELECT CAST(payload->>'bytes' AS integer),digest FROM operation_job
                 WHERE job_id=:job AND scope=:env AND kind='TRANSFER' AND owner=:owner
                   AND payload->>'direction'='EXPORT' AND state='SUCCESS' AND expires_at>clock_timestamp() AND digest IS NOT NULL
                """).param("job",job).param("env",actor.environment()).param("owner",actor.userId())
                .query((r,_) -> new Manifest(r.getInt(1),r.getBytes(2))).optional());
        if (manifest.size()<1 || manifest.size()>MAX_BYTES) throw invalid();
        TransferLimits.current().check(manifest.size(),0);
        var result = new byte[manifest.size()];
        boolean complete = false;
        try {
            int count = (manifest.size()+CHUNK-1)/CHUNK;
            int actual = db.sql("""
                    SELECT count(*) FROM operation_artifact_chunk WHERE job_id=:job AND part_no=0
                    """).param("job",job).query(Integer.class).single();
            if (actual!=count) throw invalid();
            for (int i=0;i<count;i++) readChunk(actor,job,result,i);
            if (!MessageDigest.isEqual(manifest.hash(),digest(result))) throw invalid();
            complete = true;
            return result;
        } finally {
            if (!complete) Arrays.fill(result,(byte)0);
        }
    }

    private void readChunk(ManagementActor actor,UUID job,byte[] result,int index) {
        var offset = index*CHUNK;
        int size = Math.min(CHUNK,result.length-offset);
        db.sql("""
                SELECT c.key_id,c.cipher,c.digest FROM operation_artifact_chunk c JOIN crypto_key_ref k USING(key_id)
                 WHERE c.job_id=:job AND c.part_no=0 AND c.chunk_no=:idx AND c.plain_bytes=:size
                   AND c.expires_at>clock_timestamp() AND k.purpose='TRANSFER' AND k.state='ACTIVE'
                   AND k.retired_at IS NULL AND k.external_ref=c.key_id
                """).param("job",job).param("idx",index).param("size",size).query((r,_) -> {
                    byte[] bytes = protection.open(r.getString(1),new Position(actor.environment(),job,0,index,size),r.getBytes(2));
                    try {
                        if (bytes.length!=size || !MessageDigest.isEqual(digest(bytes),r.getBytes(3))) throw invalid();
                        System.arraycopy(bytes,0,result,offset,size);
                        return true;
                    } finally {
                        Arrays.fill(bytes,(byte)0);
                    }
                }).optional().orElseThrow(TransferArtifacts::invalid);
    }

    private static SafeFailure invalid() {
        return SafeFailure.rejected("TRANSFER.ARTIFACT","이관 파일 크기·완전성·키 유효성을 확인하세요.");
    }
}
