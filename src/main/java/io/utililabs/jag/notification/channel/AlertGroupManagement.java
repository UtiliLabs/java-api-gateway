package io.utililabs.jag.notification.channel;

import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.notification.channel.AlertDestination.*;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 내부 수신자와 외부 채널 편집을 부모 그룹 하나의 검증·결재·동기화 작업으로 처리한다. */
public final class AlertGroupManagement extends ConfigurationPolicyService<@NonNull AlertDestination> {
    private final AlertMembers members;
    private final AlertSecrets secrets;
    private final ConfigurationBatch.Submission submission;

    /** 저장 도중 채널을 부분 적용하거나 네트워크에 연결하지 않는다. */
    public AlertGroupManagement(ManagementGuard guard,ConfigurationAuthority authority,ConfigurationBatch batch,
            ConfigurationBatch.Submission submission,AdministrationAudit audit,AlertMembers members,AlertSecrets secrets) {
        super(AlertDestination.TYPE,"알림 수신 대상",guard,authority,batch,submission,audit);
        this.members=members;
        this.secrets=secrets;
        this.submission=submission;
    }

    /** 신규 주소는 검증 요청에서만 허용한다. 주소 미변경 시 기존 보호 값을 유지한다. */
    public record ChannelEdit(String code,Long revision,String name,Transport transport,AlertSecrets.Input replacement) {}
    /** 검증 상태와 업무 자료를 분리한다. */
    public record Edit(String code,Long revision,String name,boolean enabled,String owner,List<UUID> members,List<ChannelEdit> channels) {
        /** 미지정한 수신자나 채널은 빈 목록이다. */
        public Edit {
            ConfigurationCode.require(code);
            members=members==null?List.of():List.copyOf(members);
            channels=channels==null?List.of():List.copyOf(channels);
        }
    }

    /** 검증 자료에는 실제 주소가 없으며 같은 세션에서만 제출할 수 있다. */
    public record Preview(ConfigurationBatch.Evidence evidence,Map<String,byte[]> proofs) {}
    /** 그룹 내용이 그대로여도 하위 채널 변경 묶음을 한 번만 조회할 수 있는 키다. */
    public record SyncTarget(String code,long revision) {}
    /** 상세에서 주소나 비밀을 입력칸의 기본값으로 보내지 않는다. */
    public record View(Edit item,List<AlertMembers.Member> recipients,Long appliedRevision,SyncTarget syncTarget,
                       boolean edit,boolean status,boolean sync,boolean delete,boolean referenced,ConfigurationAuthority.Impact impact) {}

    /** 현재 사용자에게 허용된 채널만 열 수 있다. */
    public View view(String code) {
        ConfigurationCode.require(code);
        return guard.readScoped("notifications:view",actor->{
            var item=authority.latest(actor,AlertDestination.TYPE,code);
            if (!(item.document() instanceof Group group)) throw SafeFailure.missing();
            var current=authority.operating(actor);
            var applied=current.find(AlertDestination.TYPE,code).map(row->row.revision()).orElse(null);
            var channels=new ArrayList<ChannelEdit>();
            SyncTarget target=null;
            boolean sync=actor.scope("notifications:sync").allows(item.id());
            for (String id:group.channels()) {
                var ref=authority.latest(actor,AlertDestination.TYPE,id);
                if (!(ref.document() instanceof Channel channel)) throw SafeFailure.conflict();
                if (current.find(AlertDestination.TYPE,id).filter(row->row.version().equals(ref.version())).isEmpty()) {
                    sync &= actor.scope("notifications:sync").allows(ref.id());
                    // 같은 제출의 변경 채널은 하나의 결재 묶음이다. 최종 대상은 서버가 묶음 전체로 재검사한다.
                    if (target==null && Objects.equals(applied,item.revision())) target=new SyncTarget(id,ref.revision());
                }
                channels.add(new ChannelEdit(id,ref.revision(),channel.name(),channel.transport(),null));
            }
            var edit=new Edit(code,item.revision(),group.name(),group.enabled(),group.owner(),group.members(),channels);
            return new View(edit,members.resolve(actor,group.members(),false),applied,target,
                    actor.scope("notifications:edit").allows(item.id()),actor.scope("notifications:status").allows(item.id()),
                    sync,actor.scope("notifications:delete").allows(item.id()),
                    current.items().values().stream().anyMatch(row->row.document().links().stream()
                            .anyMatch(link->link.kind()==ConfigurationKind.ALERT_CHANNEL && link.code().equals(code))),
                    authority.impact(actor,item,null));
        });
    }

    /** 승인 대기 중인 다른 변경 내용을 수신 채널에 섞지 않는다. */
    public Preview inspect(Edit input) {
        return guard.readScoped("notifications:edit",actor->{
            var proofs=new HashMap<String,byte[]>();
            var changes=changes(actor,input,proofs,false);
            var evidence=batch.inspectForms(actor,changes);
            if (evidence.checks().stream().noneMatch(row->row.changed()))
                throw SafeFailure.invalid("document","변경한 설정이 없습니다.");
            return new Preview(evidence,Map.copyOf(proofs));
        });
    }

    /** 원문을 다시 받지 않으며 변경 세대·권한 및 적용 대상 전체를 저장 직전에 대조한다. */
    public ConfigurationBatch.Result submit(Edit input,Preview preview,String reason,boolean immediate) {
        if (preview==null || preview.proofs()==null || preview.evidence()==null) throw SafeFailure.conflict();
        return guard.changeObject("notifications:edit",actor->{
            var proofs=new HashMap<>(preview.proofs());
            var changes=changes(actor,input,proofs,true);
            if (!proofs.isEmpty()) throw SafeFailure.conflict();
            return batch.saveForms(actor,changes,preview.evidence(),reason,submission,immediate);
        });
    }

    private List<ConfigurationChange<?>> changes(ManagementActor actor,Edit input,Map<String,byte[]> proofs,boolean saving) {
        if (input==null) throw SafeFailure.invalid("item","수신 그룹을 입력하세요.");
        var group=new Group(input.name(),input.enabled(),input.owner(),input.members(),
                input.channels().stream().map(entry->entry.code()).toList());
        var current=authority.operating(actor);
        var prior=current.find(AlertDestination.TYPE,input.code()).orElse(null);
        if (prior!=null && prior.document() instanceof Group original) members.resolve(actor,original.members(),false);
        var linked=linkedChannels(actor,input);
        var rows=new ArrayList<ConfigurationChange<?>>();
        rows.add(new ConfigurationChange<>(AlertDestination.TYPE,input.code(),input.revision(),group,null));
        for (var edit:input.channels()) {
            ConfigurationCode.require(edit.code());
            if (edit.code().equalsIgnoreCase(input.code())) throw SafeFailure.invalid("code","그룹과 채널 ID를 구분하세요.");
            if (edit.revision()!=null && !linked.contains(edit.code()))
                throw SafeFailure.invalid("channels","현재 그룹에 연결된 채널만 수정할 수 있습니다.");
            var target=new AlertSecrets.Target(edit.code(),edit.transport(),edit.revision());
            var before=edit.revision()==null?null:authority.latest(actor,AlertDestination.TYPE,edit.code());
            if (before!=null) {
                RowRevision.require(before.revision(),edit.revision());
                if (!(before.document() instanceof Channel channel) || channel.transport()!=edit.transport())
                    throw SafeFailure.invalid("transport","기존 채널의 유형은 변경할 수 없습니다.");
            }
            var doc=new Channel(edit.name(),true,edit.transport());
            if (before!=null && before.document().equals(doc) && edit.replacement()==null && !proofs.containsKey(edit.code())) {
                // 참조만 유지할 때에는 채널 자체 편집 권한을 요구하지 않는다.
                var active=current.find(AlertDestination.TYPE,edit.code()).orElseThrow(SafeFailure::conflict);
                if (!active.version().equals(before.version())) throw SafeFailure.conflict();
                continue;
            }
            actor.requireObject("notifications:edit",before==null?null:before.id());
            var bytes=credential(actor,target,edit,proofs,saving,before);
            rows.add(new ConfigurationChange<>(AlertDestination.TYPE,edit.code(),edit.revision(),doc,bytes));
        }
        return List.copyOf(rows);
    }

    // 수정 대상은 요청 본문이 아닌 DB의 동일한 그룹 버전에서 구한다.
    private Set<String> linkedChannels(ManagementActor actor,Edit input) {
        if (input.revision()==null) return Set.of();
        var item=authority.latest(actor,AlertDestination.TYPE,input.code());
        RowRevision.require(item.revision(),input.revision());
        if (!(item.document() instanceof Group group)) throw SafeFailure.conflict();
        return Set.copyOf(group.channels());
    }

    private byte[] credential(ManagementActor actor,AlertSecrets.Target target,ChannelEdit edit,
                              Map<String,byte[]> proofs,boolean saving,ConfigurationItem<@NonNull AlertDestination> before) {
        if (saving) {
            if (edit.replacement()!=null) throw SafeFailure.conflict();
            if (proofs.containsKey(edit.code())) return secrets.confirmed(actor,target,proofs.remove(edit.code()));
        } else if (edit.replacement()!=null) {
            var bytes=secrets.seal(target,edit.replacement());
            proofs.put(edit.code(),secrets.proof(actor,target,bytes));
            return bytes;
        }
        if (before==null || before.secret()==null) throw SafeFailure.invalid("address","새 채널의 주소를 입력하세요.");
        secrets.read(target,before.secret());
        return before.secret();
    }

    @Override public ConfigurationAuthority.Receipt retire(String code,long revision,long generation,String reason) {
        return retire(code,revision,generation,reason,(actor,doc)->{
            if (!(doc instanceof Group group)) throw SafeFailure.missing();
            members.resolve(actor,group.members(),false);
            var current=authority.operating(actor);
            for (var channel:group.channels()) {
                var latest=authority.latest(actor,AlertDestination.TYPE,channel);
                if (current.find(AlertDestination.TYPE,channel).filter(row->row.version().equals(latest.version())).isEmpty())
                    throw SafeFailure.invalid("channels","전달 채널의 변경을 먼저 처리하세요.");
            }
        });
    }
}
