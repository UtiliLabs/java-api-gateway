package io.utililabs.jag.transfer.application;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.keymaterial.TransferProtection;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.transfer.manifest.TransferPackage;
import io.utililabs.jag.transfer.mapping.TransferMapping;
import io.utililabs.jag.transfer.manifest.TransferPackageCodec;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 파일 생성과 반환 직전에 대상별 권한을 확인하며 요청자의 현재 환경을 파일 입력으로 대체하지 않는다. */
public final class TransferService {
    private static final String EDIT = "config-transfer:edit";
    private final TransferLimits limits;
    private final ManagementGuard guard;
    private final AdministrationAudit audit;
    private final TransferSource source;
    private final TransferJobStore jobs;
    private final ObjectProvider<TransferProtection> protection;
    private final JdbcClient db;

    /** 관리 노드에서만 조립한다. 키 부재는 이관만 차단한다. */
    public TransferService(ManagementGuard guard, AdministrationAudit audit, ConfigurationAuthority authority,
                           ObjectProvider<TransferProtection> protection, JdbcClient db, TransferLimits limits) {
        this.limits = limits;
        this.guard = guard;
        this.audit = audit;
        this.source = new TransferSource(authority);
        this.jobs = new TransferJobStore(db);
        this.protection = protection;
        this.db = db;
    }

    /** 서버가 조회·내보내기 권한을 적용한 선택 항목이다. */
    public record Choice(TransferPackage.Key key,String name,long revision) {}

    /** 검색 결과는 선택 상한보다 하나 더 받아 추가 검색 필요 여부를 구분한다. */
    public List<Choice> choices(ConfigurationKind kind,String keyword) {
        return guard.readScoped(EDIT,actor -> source.choices(actor,kind,keyword,limits.read().items()).stream()
                .<Choice>map(row -> new Choice(row.key(),row.name(),row.revision())).toList());
    }

    /** 원본은 현재 환경에서만 가져온다. 패키지 번호를 받았어도 내려받기 권한은 유지되지 않는다. */
    public UUID export(DeploymentEnvironment destination,List<TransferPackage.Selection> selected,boolean references) {
        return limits.execute(() -> guard.changeObject(EDIT,actor -> {
            var data = source.prepare(actor,destination,selected,references);
            // 대상에서 매핑 화면을 열 수 없는 패키지는 생성 전에 거절한다.
            TransferMapping.references(data);
            byte[] file = TransferPackageCodec.encode(data);
            try {
                // 생성한 파일도 동일한 파서의 크기·깊이·항목 제한을 통과해야 한다.
                TransferLimits.current().check(file.length,data.items().size());
                TransferPackageCodec.decode(file);
                jobs.expire(actor.environment());
                jobs.begin(actor,data.id(),data,"EXPORT",file.length);
                artifacts().write(actor,data.id(),file);
                jobs.complete(actor,data.id(),file);
                record(actor,data.id(),"이관 패키지 생성");
                return data.id();
            } finally {
                Arrays.fill(file,(byte)0);
            }
        }));
    }

    /** 자기 소유의 유효한 파일만 반환한다. 복호화 후 각 항목의 운영 버전과 권한을 재확인한다. */
    public byte[] download(UUID job) {
        return limits.execute(() -> {
            var file = guard.changeObject(EDIT,actor -> {
                byte[] bytes = artifacts().read(actor,job);
                try {
                    var data = TransferPackageCodec.decode(bytes);
                    TransferLimits.current().check(bytes.length,data.items().size());
                    if (!data.id().equals(job)) throw SafeFailure.missing();
                    source.checkDownload(actor,data);
                    record(actor,job,"이관 패키지 내려받기");
                    return bytes;
                } catch (RuntimeException failed) {
                    Arrays.fill(bytes,(byte)0);
                    throw failed;
                }
            });
            try {
                guard.readScoped(EDIT, actor -> {
                    source.checkDownload(actor,TransferPackageCodec.decode(file));
                    return true;
                });
                return file;
            } catch (RuntimeException failed) {
                Arrays.fill(file,(byte)0);
                throw failed;
            }
        });
    }

    private void record(ManagementActor actor,UUID job,String summary) {
        audit.record(actor, AuditEntry.of(AuditAction.EXPORT,"config-transfer",job,job.toString())
                .linked(null,job,null).summary(summary));
    }

    private TransferArtifacts artifacts() {
        try {
            return new TransferArtifacts(db,protection.getObject());
        } catch (org.springframework.beans.BeansException missing) {
            throw SafeFailure.unavailable("TRANSFER.KEY","이관 보호 키의 등록과 버전을 확인하세요.");
        }
    }
}
