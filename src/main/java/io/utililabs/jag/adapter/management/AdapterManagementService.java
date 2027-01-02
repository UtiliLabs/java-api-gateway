package io.utililabs.jag.adapter.management;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.shared.SourceNetworks;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.configuration.ConfigurationChange;
import io.utililabs.jag.configuration.ConfigurationCode;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.ConfigurationImportRule;
import io.utililabs.jag.configuration.ConfigurationAuthority.Validation;
import io.utililabs.jag.shared.RowRevision;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import io.utililabs.jag.configuration.ActionApproval;
import io.utililabs.jag.configuration.ConfigurationBatch;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Adapter 설정만 관리한다. 수신·송신 소켓과 풀은 적용이 확정된 뒤 실행 노드가 교체한다. */
public final class AdapterManagementService implements ConfigurationImportRule<@NonNull AdapterDocument> {
    private final ManagementGuard guard;
    private final ObjectProvider<ConfigurationBatch> batch;
    private final ConfigurationBatch.Submission submission;
    private final JdbcClient db;
    private final ConfigurationAuthority authority;
    private final AdministrationAudit audit;
    private final AdapterManagementQuery query;

    /** 공통 저장 트랜잭션에서 권한과 적용 원장 및 감사를 묶는다. */
    public AdapterManagementService(ManagementGuard guard, ConfigurationAuthority authority, AdministrationAudit audit,
                                    AdapterManagementQuery query,ObjectProvider<ConfigurationBatch> batch,
                                    ConfigurationBatch.Submission submission,JdbcClient db) {
        this.db=db;
        this.batch=batch;
        this.submission=submission;
        this.query = query;
        this.guard = guard;
        this.authority = authority;
        this.audit = audit;
    }

    /** 조회한 변경 번호와 영향 범위를 저장 시 다시 확인한다. */
    public record Detail(String code, long revision, AdapterDocument document, ConfigurationAuthority.Impact impact,
                         boolean edit, boolean status, boolean delete,boolean sync,boolean referenced,boolean applied) {}

    /** 개별 대상 조회와 조치 권한을 분리해 반환한다. */
    public Detail read(String code) {
        return guard.readScoped("adapters:view", actor -> {
            var item = authority.latest(actor,AdapterDocument.TYPE,code);
            var current=authority.operating(actor);
            // 비공개 거래의 이름과 건수는 노출하지 않고 삭제를 막는 연결 유무만 전달한다.
            boolean referenced=current.items().values().stream().anyMatch(owner->owner.document().links().stream()
                    .anyMatch(link->link.kind()==type().kind() && link.code().equals(code)));
            boolean applied=current.find(type(),code).filter(row->row.version().equals(item.version())).isPresent();
            return new Detail(code,item.revision(),item.document(),authority.impact(actor,item,null),
                    actor.scope("adapters:edit").allows(item.id()),actor.scope("adapters:status").allows(item.id()),
                    actor.scope("adapters:delete").allows(item.id()),actor.scope("adapters:sync").allows(item.id()),referenced,applied);
        });
    }

    /** 수신 통신 설정에서 고를 수 있는 활성 항목의 표시명과 허용 용도다. */
    public record TraceOption(String code,String name,boolean gid,boolean info) {}

    /** 운영 설정 중 조회 가능한 요청 항목만 제공하며 추출 예시나 실제 값을 노출하지 않는다. */
    public List<TraceOption> traceOptions() {
        return guard.readScoped("adapters:edit",actor->{
            var scope=actor.scope("value-extraction:view");
            return authority.operating(actor).all(io.utililabs.jag.policy.ValueItemDocument.TYPE).stream()
                    .filter(item->scope.allows(item.id()) && item.document().enabled() && !item.document().secret()
                            && "REQUEST".equals(item.document().direction()))
                    .<TraceOption>map(item->new TraceOption(item.code(),item.document().name(),
                            item.document().purposes().contains("TRACE_ID"),item.document().purposes().contains("LOG")))
                    .filter(option->option.gid() || option.info()).toList();
        });
    }

    /** 대시보드에서 선택할 수 있는 활성 통신 설정이다. */
    public record DashboardChannel(String adapter,String name,String key,String channel,boolean receiving,boolean preferred,boolean inspect) {}

    /** 운영 버전 한 세대에서 환경·객체 권한과 사용 여부를 확인해 양방향 기본 선택을 함께 반환한다. */
    public List<DashboardChannel> dashboardChannels() {
        return guard.readScoped("dashboard:view", actor -> {
            var result = new java.util.ArrayList<DashboardChannel>();
            for (var item : authority.operating(actor).items().values()) {
                if (!(item.document() instanceof AdapterDocument doc) || !doc.enabled()
                        || !actor.scope("dashboard:view").allows(item.id())) continue;
                // MON-01은 관측 전용이다. 관리 상세로 이동할 권한(MON-02)은 별도로 판정한다.
                boolean inspect = actor.scope("adapters:view").allows(item.id());
                for (var channel : doc.channels()) {
                    if (channel.enabled()) result.add(new DashboardChannel(item.code(),doc.name(),channel.key(),
                            channel.name(),channel instanceof HttpServerChannel,!doc.dashboardHidden().contains(channel.key()),inspect));
                }
            }
            return List.copyOf(result);
        });
    }

    /** 사용자가 저장 확인창에서 확인한 문서와 결재 조건이다. */
    public record Checked(String digest,long generation,boolean required,boolean instant) {}

    /** 입력 검증만 요청한다. 저장·거래 송신·적용 작업 없이 문서 요약값과 운영 세대를 반환한다. */
    public Checked check(String code, Long revision, AdapterDocument document) {
        return guard.readScoped("adapters:edit",actor -> {
            ConfigurationCode.require(code);
            var before = revision == null ? null : authority.latest(actor,AdapterDocument.TYPE,code);
            actor.requireObject("adapters:edit",before == null ? null : before.id());
            verify(actor,document,before);
            var proof=authority.validate(actor,new ConfigurationChange<>(AdapterDocument.TYPE,code,revision,document,null));
            var object=before==null?null:before.id();
            var rule=ActionApproval.resolve(db,actor,"adapters:edit",object);
            if (rule.required()) actor.requireObject("adapters:request",object);
            return new Checked(proof.digest(),proof.generation(),rule.required(),rule.required() && rule.instant());
        });
    }

    @Override
    public ConfigurationType<@NonNull AdapterDocument> type() {
        return AdapterDocument.TYPE;
    }

    @Override
    public void check(ManagementActor actor,String code,@NonNull AdapterDocument document,ConfigurationItem<@NonNull AdapterDocument> before) {
        ConfigurationCode.require(code);
        verify(actor,document,before);
    }

    private void verify(ManagementActor actor, AdapterDocument document, ConfigurationItem<@NonNull AdapterDocument> before) {
        validate(document);
        var connectors = query.connectors(actor.environment());
        for (var channel : document.channels()) {
            if (channel instanceof HttpServerChannel server && !connectors.contains(
                    new AdapterManagementQuery.Connector(server.host(),server.port(),server.scheme(),server.clientCertificate()))) {
                // 장애가 난 포트를 목록에서 읽지 못해도 기존 수신을 중지할 수 있어야 한다.
                if (before != null && (!document.enabled() || !server.enabled()) && before.document().channels().stream()
                        .anyMatch(c -> c instanceof HttpServerChannel old && old.key().equals(server.key())
                                && old.connector().equals(server.connector()) && old.scheme().equals(server.scheme())
                                && old.clientCertificate().equals(server.clientCertificate()))) continue;
                throw SafeFailure.conflict("ADAPTER.CONNECTOR_CHANGED", "공통 업무 수신 주소를 다시 확인하세요.");
            }
        }
        if (before != null && statusChanged(before.document(),document)) {
            actor.requireObject("adapters:status",before.id());
        }
    }

    /** 최초 등록에는 변경 번호가 없고 수정은 변경 번호와 운영 세대를 모두 확인한다. */
    public ConfigurationAuthority.Receipt save(String code, Long revision, AdapterDocument document,
                                                Checked confirmed, String reason) {
        return change(code,revision,document,confirmed,reason,false);
    }

    /** 사용 중지가 적용되고 참조가 없는 설정만 폐기한다. */
    public ConfigurationAuthority.Receipt retire(String code, long revision, Long generation, String reason) {
        return change(code,revision,null,generation == null ? null : new Checked("",generation,false,false),reason,true);
    }

    private ConfigurationAuthority.Receipt change(String code, Long revision, AdapterDocument document,
                                                    Checked confirmed, String reason, boolean retire) {
        var permission = retire ? "adapters:delete" : "adapters:edit";
        return guard.changeObject(permission, actor -> {
            ConfigurationCode.require(code);
            if (reason == null || reason.isBlank() || reason.length()>500 || reason.chars().anyMatch(Character::isISOControl)) {
                throw SafeFailure.invalid("reason","변경 사유를 한 줄로 1~500자 입력하세요.");
            }
            var before = revision == null ? null : authority.latest(actor,AdapterDocument.TYPE,code);
            actor.requireObject(permission, before == null ? null : before.id());
            if (before != null) {
                if (revision==null) throw SafeFailure.conflict();
                RowRevision.require(before.revision(),revision);
                if (confirmed == null) throw SafeFailure.conflict();
                if (retire) authority.impact(actor,before,confirmed.generation());
            }
            var change = new ConfigurationChange<>(AdapterDocument.TYPE,code,revision,document,null);
            if (!retire) {
                if (confirmed==null) throw SafeFailure.conflict();
                authority.requireValidated(actor,change,new Validation(confirmed.digest(),confirmed.generation()));
                var rule=ActionApproval.resolve(db,actor,permission,before==null?null:before.id());
                if (confirmed.required()!=rule.required() || confirmed.instant()!=(rule.required() && rule.instant()))
                    throw SafeFailure.conflict("CONFIG.APPROVAL_CHANGED","결재 조건이 바뀌었습니다. 다시 검증하세요.");
                verify(actor,document,before);
            }
            ConfigurationAuthority.Receipt result;
            if (!retire && confirmed.required()) {
                var submitted=batch.getObject().submitManaged(actor,change,submission,reason.strip(),confirmed.instant());
                result=new ConfigurationAuthority.Receipt(List.<ConfigurationAuthority.Saved>of(new ConfigurationAuthority.Saved(code,
                        submitted.saved().getFirst().revision(),true)),submitted.deployment(),submitted.approval());
            } else {
                result=authority.apply(actor,reason.strip(),List.of(change));
            }
            var object = before == null ? authority.latest(actor,AdapterDocument.TYPE,code).id() : before.id();
            audit.record(actor,AuditEntry.of(retire ? AuditAction.DELETE : AuditAction.SAVE,"adapters",object,code)
                    .linked(result.approval(),null,result.deployment()).reason(reason.strip())
                    .change("revision",revision,result.items().getFirst().revision())
                    .summary(retire ? "Adapter 폐기" : "Adapter 설정 저장"));
            return result;
        });
    }

    static boolean statusChanged(AdapterDocument before, AdapterDocument after) {
        if (before.enabled()!=after.enabled()) return true;
        for (var old : before.channels()) {
            var next = after.channels().stream().filter(c -> c.key().equals(old.key())).findFirst().orElse(null);
            if (next == null || next.enabled()!=old.enabled() || next.getClass()!=old.getClass()) return true;
            if (old instanceof HttpClientChannel client && next instanceof HttpClientChannel changed) {
                for (var endpoint : client.endpoints()) {
                    if (changed.endpoints().stream().noneMatch(e -> e.id().equals(endpoint.id())
                            && e.enabled()==endpoint.enabled())) return true;
                }
            }
        }
        return false;
    }

    static void validate(AdapterDocument document) {
        if (document == null || document.name().length()>200 || document.name().chars().anyMatch(Character::isISOControl)) {
            throw SafeFailure.invalid("name","Adapter 이름을 한 줄로 1~200자 입력하세요.");
        }
        for (var channel : document.channels()) {
            if (channel.key().length()>64 || channel.name().length()>200 || channel.key().chars().anyMatch(Character::isWhitespace)
                    || channel.key().chars().anyMatch(Character::isISOControl) || channel.name().chars().anyMatch(Character::isISOControl)) {
                throw SafeFailure.invalid("channels","통신 설정 키와 이름을 확인하세요.");
            }
            if (channel instanceof HttpServerChannel server) {
                if (!"HTTPS".equals(server.scheme()) || "NONE".equals(server.clientCertificate())
                        || server.host().length()>253 || server.allowedNetworks().size()>256) {
                    throw SafeFailure.invalid("channels","업무 HTTPS Connector와 Client 인증서 요청 정책을 확인하세요.");
                }
                try {
                    new SourceNetworks(server.allowedNetworks());
                } catch (IllegalArgumentException invalid) {
                    throw SafeFailure.invalid("allowedNetworks","허용 IP 또는 CIDR을 확인하세요.");
                }
            } else if (channel instanceof HttpClientChannel client && client.endpoints().stream()
                    .anyMatch(endpoint -> endpoint.base().toString().length()>2048)) {
                throw SafeFailure.invalid("endpoints","대상 서버 기본 주소를 2048자 이하로 입력하세요.");
            }
        }
    }
}
