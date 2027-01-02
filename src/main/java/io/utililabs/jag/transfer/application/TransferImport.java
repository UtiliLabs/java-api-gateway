package io.utililabs.jag.transfer.application;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.ConfigurationBatch;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.TimeOrderedId;
import io.utililabs.jag.transfer.manifest.TransferPackage;
import io.utililabs.jag.transfer.manifest.TransferPackageCodec;
import io.utililabs.jag.transfer.mapping.TransferMapping;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 가져오기 원문은 보관하지 않는다. 검증 시점과 저장 시점에 각각 대상·참조·권한을 확인한다. */
public final class TransferImport {
    private static final String EDIT = "config-transfer:edit";
    private final ManagementGuard guard;
    private final ConfigurationBatch batch;
    private final ConfigurationBatch.Submission submission;
    private final TransferJobStore jobs;
    private final AdministrationAudit audit;

    /** 관리 평면의 동일 트랜잭션을 쓰는 원장과 승인 서비스로 조립한다. */
    public TransferImport(ManagementGuard guard,ConfigurationBatch batch,ConfigurationBatch.Submission submission,
                          JdbcClient db,AdministrationAudit audit) {
        this.guard = guard;
        this.batch = batch;
        this.submission = submission;
        this.jobs = new TransferJobStore(db);
        this.audit = audit;
    }

    /** 파일 변경 시 이전 검증은 사용할 수 없다. */
    public record Input(byte[] file,List<TransferMapping.Replacement> mappings,List<TransferMapping.Rename> renames,String conflict,
                        String digest,ConfigurationBatch.Evidence evidence,String reason,boolean immediate) {
        @Override public String toString() { return "이관 입력"; }
    }

    /** 파일에 포함된 참조 이름만 추출한다. 운영 자료로 해석하지 않는다. */
    public record Info(UUID id,String source,String destination,List<TransferMapping.Ref> refs,List<TransferPackage.Key> keys) {}
    /** 파일과 적용 선택에 묶인 검증 요약값 및 변경 전후 비교다. */
    public record Review(String digest,ConfigurationBatch.Preview preview) {}
    /** 승인 요청과 적용 작업은 저장 결과에서 구분한다. */
    public record Receipt(UUID id,ConfigurationBatch.Result result) {}

    /** 대상 환경이 일치하는 파일만 참조 매핑 화면으로 보낸다. */
    public Info inspect(Input input) {
        return guard.readScoped(EDIT,actor -> {
            var file = parse(actor,input);
            return new Info(file.id(),file.source().name(),file.destination().name(),TransferMapping.references(file),
                    file.items().stream().map(TransferPackage.Entry::key).toList());
        });
    }

    /** 충돌 중단을 선택해도 사용자가 기존 문서와 입력을 비교할 수 있다. */
    public Review validate(Input input) {
        return guard.readScoped(EDIT,actor -> {
            var file = parse(actor,input);
            return new Review(digest(input),batch.preview(actor,TransferMapping.mapped(file,input.mappings(),input.renames())));
        });
    }

    /** 저장에 실패하면 작업·설정·신청·감사를 함께 취소한다. 응답 유실 시 같은 패키지를 재등록하지 않는다. */
    public Receipt save(Input input) {
        return guard.changeObject(EDIT,actor -> {
            var file = parse(actor,input);
            if (!digest(input).equals(input.digest()) || input.evidence()==null) throw SafeFailure.conflict();
            var reason = input.reason()==null ? "" : input.reason().strip();
            if (reason.isBlank() || reason.length()>500 || reason.chars().anyMatch(Character::isISOControl)) {
                throw SafeFailure.invalid("reason","사유를 제어 문자 없이 1~500자로 입력하세요.");
            }
            var id = TimeOrderedId.next();
            jobs.begin(actor,id,file,"IMPORT",input.file().length);
            var result = batch.save(actor,TransferMapping.mapped(file,input.mappings(),input.renames()),input.evidence(),
                    "CANDIDATE".equals(input.conflict()),reason,submission,input.immediate());
            jobs.complete(actor,id,input.file(),result);
            audit.record(actor,AuditEntry.of(AuditAction.IMPORT,"config-transfer",id,file.id().toString())
                    .linked(result.approval(),id,result.deployment()).reason(reason).summary("설정 이관 "+result.saved().size()+"건 저장"));
            return new Receipt(id,result);
        });
    }

    private static String digest(Input input) {
        // 원본 파일이 같더라도 충돌 처리나 참조 매핑을 바꿨다면 다시 검증한다.
        var fileHash = HexFormat.of().formatHex(TransferPackageCodec.digest(input.file()));
        var binding = tools.jackson.databind.json.JsonMapper.shared().writeValueAsBytes(
                java.util.Arrays.asList(fileHash,input.conflict(),input.mappings(),input.renames()));
        return HexFormat.of().formatHex(TransferPackageCodec.digest(binding));
    }

    private static TransferPackage parse(ManagementActor actor,Input input) {
        if (!"STOP".equals(input.conflict()) && !"CANDIDATE".equals(input.conflict())) {
            throw SafeFailure.invalid("conflict","충돌 처리 방식을 선택하세요.");
        }
        var limits = TransferLimits.current();
        limits.check(input.file().length,0);
        var file = TransferPackageCodec.decode(input.file());
        limits.check(input.file().length,file.items().size());
        if (!file.destination().name().equals(actor.environment())) {
            throw SafeFailure.invalid("file","패키지 대상과 현재 환경이 일치하지 않습니다.");
        }
        return file;
    }
}
