package io.utililabs.jag.oauth.internal.policy;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import io.utililabs.jag.shared.*;
import java.util.*;
import static io.utililabs.jag.oauth.OAuthPolicyDocument.*;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 승인된 서버·Access 정책 열만 편집한다. 사용자 로그인·갱신·개인 키·발급 결과는 편집 파일에 넣지 않는다. */
public final class PolicyWorkbookTemplate implements SettingsTemplate<@NonNull OAuthPolicyDocument> {
    private static final @NonNull Column ID=new Column("id","정책 ID",24);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","유형은 AUTH_SERVER 또는 ACCESS_POLICY입니다. 사용자 인증·갱신 서버는 제외합니다. 같은 ID의 유형별 시트에 상세 한 행을 작성하세요.",
            List.<Column>of(ID,new Column("type","저장 유형",23),new Column("name","정책 이름",36),new Column("enabled","사용 여부",16)),
            List.of("TKN-COM-001","ACCESS_POLICY","업무 발급 정책","미사용"),Set.of("id","type"),Set.of()),
        new Tab("AUTH_SERVER","자체 발급 서버입니다. Client Credentials만 편집합니다. JWT라면 서명 키 ID가 필요합니다.",
            List.<Column>of(ID,new Column("issuer","발급자 HTTPS 주소",52),new Column("policy","기본 토큰 정책 ID",26),
                new Column("signing","서명 키 ID",24),new Column("window","실패 집계 시간(초)",23,true),
                new Column("attempts","실패 제한(회)",17,true),new Column("lock","잠금 시간(초)",19,true)),
            List.of("ATH-COM-001","https://issuer.example.invalid","TKN-COM-001","KEY-COM-001","300","10","300"),
            Set.of("id"),Set.of("signing"),List.of("id")),
        new Tab("ACCESS_POLICY","Refresh 설정은 단건 편집에서만 변경합니다. JWT는 승인된 서명 알고리즘이 필요합니다. OPAQUE로 변경할 때 algorithm을 CLEAR에 적으세요.",
            List.<Column>of(ID,new Column("format","토큰 형식",18),new Column("algorithm","서명 알고리즘",18),
                new Column("seconds","Access 유효 시간(초)",24,true),new Column("skew","시계 오차(초)",18,true)),
            List.of("TKN-COM-001","JWT","RS256","900","30"),Set.of("id"),Set.of("algorithm"),List.of("id")),
        new Tab("AUDIENCE","토큰 정책에서 허용하는 Audience 공통 코드별 한 행입니다. 중복 없이 한 건 이상 입력하세요.",
            List.<Column>of(ID,new Column("audience","Audience 코드",30)),List.of("TKN-COM-001","JAG_API"),
            Set.of("id","audience"),Set.of()));
    private final PolicyQuery query;

    /** 업무 목록의 필터·권한·정렬을 공유한다. */
    public PolicyWorkbookTemplate(PolicyQuery query) { this.query=query; }
    @Override public ConfigurationType<@NonNull OAuthPolicyDocument> type() { return TOKEN; }
    @Override public ConfigurationType<@NonNull OAuthPolicyDocument> typeFor(Row row) {
        return switch(row.required("type")) {
            case "AUTH_SERVER" -> SERVER;
            case "ACCESS_POLICY" -> TOKEN;
            default -> throw row.error("type","AUTH_SERVER 또는 ACCESS_POLICY를 입력하세요.");
        };
    }
    @Override public String title() { return "인증 정책 관리"; }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public List<Selection<@NonNull OAuthPolicyDocument>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit,true).items().stream().map(row->
                new Selection<>("AUTH_SERVER".equals(row.type())?SERVER:TOKEN,row.code())).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull OAuthPolicyDocument policy) {
        var data=List.of(List.of(id,policy.policyType().kind().name(),policy.name(),flag(policy.enabled())));
        var server=policy.server();
        if (server!=null) {
            // 보호 설정이 있는 서버를 좁은 양식으로 덮어쓰지 않는다.
            if (!server.grants().equals(List.of(Grant.CLIENT_CREDENTIALS)))
                throw SafeFailure.invalid("type","사용자 인증·갱신 서버는 편집 대상에서 제외하세요.");
            return Map.of("DATA",data,"AUTH_SERVER",List.of(List.of(id,server.issuer(),server.defaultPolicy(),
                    Objects.toString(server.signingKey(),""),String.valueOf(server.failures().window()),
                    String.valueOf(server.failures().attempts()),String.valueOf(server.failures().lock()))));
        }
        var access=policy.access();
        return Map.of("DATA",data,"ACCESS_POLICY",List.of(List.of(id,access.format().name(),
                Objects.toString(access.algorithm(),""),Integer.toString(access.seconds()),Integer.toString(access.skew()))),
                "AUDIENCE",access.audiences().stream().map(value->List.of(id,value)).toList());
    }

    /** 갱신 허용 및 횟수·기간은 파일에 보내지 않고 최신 권위값을 보존한다. */
    @Override public @NonNull OAuthPolicyDocument mergeProtected(@NonNull OAuthPolicyDocument incoming,@NonNull OAuthPolicyDocument current) {
        if (current.access()==null || current.access().refresh()==null) return incoming;
        var a=incoming.access();
        return new OAuthPolicyDocument(incoming.name(),incoming.enabled(),null,
                new Access(a.format(),a.algorithm(),a.seconds(),a.skew(),a.audiences(),current.access().refresh()));
    }

    @Override public @NonNull OAuthPolicyDocument assemble(Row parent,Map<String,List<Row>> children) {
        var type=typeFor(parent);
        for (var entry:children.entrySet()) {
            if (!entry.getValue().isEmpty() && !entry.getKey().equals(type.kind().name())
                    && !(type==TOKEN && entry.getKey().equals("AUDIENCE")))
                throw entry.getValue().getFirst().error("id","DATA의 정책 유형과 맞지 않는 상세 행입니다.");
        }
        var rows=children.getOrDefault(type.kind().name(),List.of());
        if (rows.isEmpty()) throw parent.error("type","해당 유형의 상세 행이 없습니다.");
        if (rows.size()>1) throw rows.get(1).error("id","상세 행은 정책마다 하나만 입력하세요.");
        var row=rows.getFirst();
        var name=parent.required("name");
        boolean enabled=parent.flag("enabled");
        if (type==SERVER) {
            var signing=row.get("signing");
            return new OAuthPolicyDocument(name,enabled,new Server(row.required("issuer"),List.of(Grant.CLIENT_CREDENTIALS),
                    row.required("policy"),signing.isBlank()?null:signing,
                    new FailureLimit(row.integer("window"),row.integer("attempts"),row.integer("lock"))),null);
        }
        var audiences=new LinkedHashSet<String>();
        for (var item:children.getOrDefault("AUDIENCE",List.of()))
            if (!audiences.add(item.required("audience"))) throw item.error("audience","중복된 Audience입니다.");
        if (audiences.isEmpty()) throw parent.error("id","AUDIENCE 시트에 허용 대상을 입력하세요.");
        var format=row.choice("format",Format.class);
        if (format==Format.OPAQUE && !row.get("algorithm").isBlank())
            throw row.error("algorithm","OPAQUE의 서명 알고리즘은 비워 주세요.");
        return new OAuthPolicyDocument(name,enabled,null,new Access(format,format==Format.JWT?
                row.choice("algorithm",Algorithm.class):null,row.integer("seconds"),row.integer("skew"),List.copyOf(audiences),null));
    }
}
